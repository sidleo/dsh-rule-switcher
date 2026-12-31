import test from 'node:test'
import assert from 'node:assert/strict'
import { BUILTIN_PRESETS, BUILTIN_REVISION, BUILTIN_RULES } from '../src/builtins'
import { renderActiveRules } from '../src/render'
import type { PresetRecord, PublicPreset, PublicRule, RuleRecord, SessionInfo } from '../src/protocol'
import { RuleStore } from '../src/store'
import { MemoryDomain, createStore } from './helpers'

function ruleByTitle(store: RuleStore, title: string): PublicRule {
  const rule = store.getState().rules.find((item) => item.title === title)
  assert.ok(rule, `missing rule ${title}`)
  return rule
}

function presetByName(store: RuleStore, name: string): PublicPreset {
  const preset = store.getState().presets.find((item) => item.name === name)
  assert.ok(preset, `missing preset ${name}`)
  return preset
}

async function rejectsWithCode(promise: Promise<unknown>, code: string): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.equal((error as { code?: string }).code, code)
    return true
  })
}

function storedRule(id: string, title: string, builtin: boolean, order: number): RuleRecord {
  return { id, title, category: builtin ? '旧分类' : '通用', body: `正文：${title}`, builtin, order, createdAt: 1, updatedAt: 1 }
}

function storedPreset(id: string, name: string, builtin: boolean, order: number, ruleIds: string[]): PresetRecord {
  return { id, name, description: '', ruleIds, builtin, order, createdAt: 1, updatedAt: 1 }
}

test('initialize seeds the built-in rules and presets', async () => {
  const { store, domain } = await createStore()
  const state = store.getState()
  assert.equal(state.rules.length, 15)
  assert.equal(state.presets.length, 5)
  assert.equal(state.defaultPresetId, null)
  assert.deepEqual(state.rules.map((rule) => rule.id), BUILTIN_RULES.map((rule) => rule.id))
  assert.deepEqual(state.presets.map((preset) => preset.id), BUILTIN_PRESETS.map((preset) => preset.id))
  assert.equal(domain.settings.builtinVersion, BUILTIN_REVISION)
})

test('new sessions snapshot the default and later default changes only affect new sessions', async () => {
  const { store } = await createStore()
  const execute = presetByName(store, '执行与改动')
  const delivery = presetByName(store, '复核交付')
  await store.setDefault(execute.id)
  const sessionA: SessionInfo = { id: 'session-a' }
  const first = store.getState(sessionA)
  assert.deepEqual(first.session?.ruleIds, execute.ruleIds)
  assert.equal(first.session?.presetId, execute.id)
  await store.flush()

  await store.setDefault(delivery.id)
  const again = store.getState(sessionA)
  assert.deepEqual(again.session?.ruleIds, execute.ruleIds)
  assert.equal(again.session?.presetId, execute.id)
  const sessionB: SessionInfo = { id: 'session-b' }
  assert.equal(store.getState(sessionB).session?.presetId, delivery.id)
})

test('a preset is copied into a session and editing the preset does not change that session', async () => {
  const { store } = await createStore()
  const session: SessionInfo = { id: 'session-copy' }
  const execute = presetByName(store, '执行与改动')
  await store.applyPresetToSession(session, execute.id)
  const original = store.getState(session).session?.ruleIds
  assert.deepEqual(original, execute.ruleIds)

  const writing = ruleByTitle(store, '写作风格与受众')
  await store.updatePreset(execute.id, {
    name: execute.name,
    description: 'changed',
    ruleIds: [writing.id],
  })
  const after = store.getState(session)
  assert.deepEqual(after.session?.ruleIds, original)
  assert.notEqual(after.session?.presetId, execute.id)
  assert.equal(after.session?.presetId, null)
})

test('toggling rules changes the matching preset label', async () => {
  const { store } = await createStore()
  const session: SessionInfo = { id: 'session-toggle' }
  const before = presetByName(store, '动手前')
  await store.setSessionRules(session, [before.ruleIds[0]!])
  assert.equal(store.getState(session).session?.presetId, null)
  await store.setSessionRules(session, before.ruleIds)
  assert.equal(store.getState(session).session?.presetId, before.id)
  await store.setSessionRules(session, [])
  const empty = store.getState(session).session
  assert.deepEqual(empty?.ruleIds, [])
  assert.equal(empty?.presetId, null)
})

test('editing a rule body reaches every active session', async () => {
  const { store } = await createStore()
  const session: SessionInfo = { id: 'session-live' }
  const writing = presetByName(store, '写作表达')
  await store.applyPresetToSession(session, writing.id)
  const wording = ruleByTitle(store, '措辞')
  assert.match(renderActiveRules(store.getActiveRules(session)), /一词一义/)
  await store.updateRule(wording.id, {
    title: wording.title,
    category: wording.category,
    body: '新的规则正文。',
  })
  const rendered = renderActiveRules(store.getActiveRules(session))
  assert.match(rendered, /新的规则正文。/)
  assert.doesNotMatch(rendered, /一词一义/)
})

test('deleting a rule removes it from presets, sessions and durable records', async () => {
  const { store, domain } = await createStore()
  const execute = presetByName(store, '执行与改动')
  await store.setDefault(execute.id)
  const session: SessionInfo = { id: 'session-delete' }
  const target = ruleByTitle(store, '最小改动')
  assert.ok(store.getState(session).session?.ruleIds.includes(target.id))
  await store.deleteRule(target.id)
  const state = store.getState(session)
  assert.ok(!state.rules.some((rule) => rule.id === target.id))
  assert.ok(!state.session?.ruleIds.includes(target.id))
  for (const preset of state.presets) assert.ok(!preset.ruleIds.includes(target.id))
  await store.flush()
  assert.ok(!domain.sessions.records.get(session.id)?.ruleIds.includes(target.id))
  assert.ok(!store.getActiveRules(session).some((rule) => rule.id === target.id))
})

test('forks and subagents inherit the parent selection at creation', async () => {
  const { store } = await createStore()
  const parent: SessionInfo = { id: 'parent' }
  const writing = ruleByTitle(store, '写作风格与受众')
  const core = ruleByTitle(store, '核心原则')
  await store.setSessionRules(parent, [writing.id])
  const child: SessionInfo = { id: 'child', parentSessionId: 'parent' }
  assert.deepEqual(store.getState(child).session?.ruleIds, [writing.id])
  await store.setSessionRules(parent, [core.id])
  assert.deepEqual(store.getState(child).session?.ruleIds, [writing.id])
  await store.setSessionRules(parent, [])
  const emptyChild: SessionInfo = { id: 'child-empty', parentSessionId: 'parent' }
  assert.deepEqual(store.getState(emptyChild).session?.ruleIds, [])
})

test('validation rejects bad input and duplicate names', async () => {
  const { store } = await createStore()
  await rejectsWithCode(store.createRule({ title: '写作风格与受众', body: 'x' }), 'duplicate_rule_title')
  await rejectsWithCode(store.createRule({ title: '', body: 'x' }), 'invalid_title')
  await rejectsWithCode(store.createRule({ title: '新规则', body: '   ' }), 'invalid_body_text')
  await rejectsWithCode(store.createRule({ title: '新规则', category: 'x'.repeat(21), body: 'ok' }), 'invalid_category')
  await rejectsWithCode(store.createPreset({ name: '动手前', ruleIds: [] }), 'duplicate_preset_name')
  await rejectsWithCode(store.setSessionRules({ id: 'bad-session' }, ['missing']), 'rule_not_found')
  await rejectsWithCode(store.updateRule('missing', { title: 'a', body: 'b' }), 'rule_not_found')
  await rejectsWithCode(store.deletePreset('missing'), 'preset_not_found')
})

test('deleting the default preset clears the default', async () => {
  const { store } = await createStore()
  const delivery = presetByName(store, '复核交付')
  await store.setDefault(delivery.id)
  assert.equal(store.getState().defaultPresetId, delivery.id)
  await store.deletePreset(delivery.id)
  assert.equal(store.getState().defaultPresetId, null)
})

test('saveSessionAsPreset stores the current rule set as a reusable preset', async () => {
  const { store } = await createStore()
  const session: SessionInfo = { id: 'session-save' }
  const ruleIds = [ruleByTitle(store, '写作风格与受众').id, ruleByTitle(store, '措辞').id]
  await store.setSessionRules(session, ruleIds)
  const saved = await store.saveSessionAsPreset(session, '我的组合', '保存当前规则')
  const state = store.getState(session)
  const found = state.presets.find((preset) => preset.id === saved.id)
  assert.ok(found)
  assert.equal(found.name, '我的组合')
  assert.deepEqual(found.ruleIds, ruleIds)
  assert.equal(state.session?.presetId, saved.id)
})

test('restore built-ins resets built-ins and keeps custom content', async () => {
  const { store } = await createStore()
  const writing = ruleByTitle(store, '写作风格与受众')
  const core = ruleByTitle(store, '核心原则')
  const writingPreset = presetByName(store, '写作表达')
  await store.updateRule(writing.id, { title: '改过的写作风格', category: writing.category, body: '改过的正文' })
  await store.deleteRule(core.id)
  await store.updatePreset(writingPreset.id, { name: '改过的组合', description: 'changed', ruleIds: [writing.id] })
  await store.createRule({ title: '自定义规则', body: '自定义正文' })
  await store.createPreset({ name: '自定义组合', ruleIds: [writing.id] })
  await store.restoreBuiltins()
  const state = store.getState()
  for (const expected of BUILTIN_RULES) {
    const actual = state.rules.find((rule) => rule.id === expected.id)
    assert.ok(actual)
    assert.equal(actual.title, expected.title)
    assert.equal(actual.body, expected.body)
  }
  for (const expected of BUILTIN_PRESETS) {
    const actual = state.presets.find((preset) => preset.id === expected.id)
    assert.ok(actual)
    assert.equal(actual.name, expected.name)
    assert.deepEqual(actual.ruleIds, expected.ruleIds)
  }
  assert.ok(state.rules.some((rule) => rule.title === '自定义规则'))
  assert.ok(state.presets.some((preset) => preset.name === '自定义组合'))
})

test('restore built-ins refuses to overwrite a conflicting custom name', async () => {
  const { store } = await createStore()
  const target = BUILTIN_RULES[0]!
  await store.deleteRule(target.id)
  await store.createRule({ title: target.title, body: 'custom' })
  await rejectsWithCode(store.restoreBuiltins(), 'builtin_conflict')
})

test('a failed session write rolls back the in-memory selection', async () => {
  const { store, domain } = await createStore()
  const session: SessionInfo = { id: 'session-fail' }
  const initial = store.getState(session).session?.ruleIds ?? []
  await store.flush()
  domain.sessions.failNextPut = true
  await rejectsWithCode(store.setSessionRules(session, [BUILTIN_RULES[0]!.id]), 'write_failed')
  assert.deepEqual(store.getState(session).session?.ruleIds, initial)
  await store.flush()
})

test('public state arrays are copies and cannot mutate stored records', async () => {
  const { store } = await createStore()
  const session: SessionInfo = { id: 'session-copy' }
  const firstRule = BUILTIN_RULES[0]!
  await store.setSessionRules(session, [firstRule.id])
  const first = store.getState(session)
  assert.ok(first.session)
  first.session.ruleIds.push(BUILTIN_RULES[1]!.id)
  first.rules[0]!.title = 'mutated'
  const firstPreset = first.presets[0]!
  firstPreset.name = 'mutated'
  firstPreset.ruleIds.push(BUILTIN_RULES[1]!.id)
  const second = store.getState(session)
  assert.deepEqual(second.session?.ruleIds, [firstRule.id])
  assert.equal(second.rules[0]?.title, firstRule.title)
  const intact = second.presets.find((preset) => preset.id === BUILTIN_PRESETS[0]!.id)
  assert.equal(intact?.name, BUILTIN_PRESETS[0]!.name)
  assert.deepEqual(intact?.ruleIds, BUILTIN_PRESETS[0]!.ruleIds)
})

test('sessions and settings survive reopening the same domain', async () => {
  const { store, domain } = await createStore()
  const delivery = presetByName(store, '复核交付')
  await store.setDefault(delivery.id)
  const session: SessionInfo = { id: 'session-reopen' }
  const writing = ruleByTitle(store, '写作风格与受众')
  await store.setSessionRules(session, [writing.id])
  await store.flush()
  const reopened = new RuleStore(domain, { now: () => Date.now(), newId: () => 'reopen' })
  await reopened.initialize()
  const state = reopened.getState(session)
  assert.deepEqual(state.session?.ruleIds, [writing.id])
  assert.equal(state.defaultPresetId, delivery.id)
  assert.equal(state.rules.length, BUILTIN_RULES.length)
})

test('an older built-in catalog is replaced while custom content is kept', async () => {
  const domain = new MemoryDomain()
  const oldRuleIds = [
    'builtin-diverge', 'builtin-follow', 'builtin-clarify', 'builtin-execute', 'builtin-incremental',
    'builtin-verify', 'builtin-judge', 'builtin-answer-first', 'builtin-explain',
  ]
  const oldPresetIds = ['builtin-explore', 'builtin-follow', 'builtin-execute', 'builtin-clarify', 'builtin-explain']
  for (const [index, id] of oldRuleIds.entries()) {
    await domain.rules.put(id, storedRule(id, `旧规则 ${index}`, true, (index + 1) * 10))
  }
  for (const [index, id] of oldPresetIds.entries()) {
    await domain.presets.put(id, storedPreset(id, `旧组合 ${index}`, true, (index + 1) * 10, ['builtin-diverge']))
  }
  await domain.rules.put('r_custom', storedRule('r_custom', '我的规则', false, 500))
  await domain.presets.put('p_custom', storedPreset('p_custom', '我的组合', false, 500, ['builtin-diverge', 'r_custom']))
  await domain.sessions.put('session-legacy', { ruleIds: ['builtin-diverge', 'r_custom', 'builtin-explain'], updatedAt: 1 })
  domain.settings = { seeded: true, defaultPresetId: 'builtin-execute' }
  const warnings: string[] = []
  const store = new RuleStore(domain, { logger: { warn: (message) => { warnings.push(message) } }, now: () => 5000, newId: () => 'x' })
  await store.initialize()

  const state = store.getState({ id: 'session-legacy' })
  const currentRuleIds = new Set(state.rules.map((rule) => rule.id))
  for (const id of oldRuleIds) assert.ok(!currentRuleIds.has(id), `old rule ${id} should be gone`)
  const currentPresetIds = new Set(state.presets.map((preset) => preset.id))
  for (const id of oldPresetIds) assert.ok(!currentPresetIds.has(id), `old preset ${id} should be gone`)
  assert.equal(state.rules.length, BUILTIN_RULES.length + 1)
  assert.equal(state.presets.length, BUILTIN_PRESETS.length + 1)
  assert.equal(state.defaultPresetId, null)
  assert.deepEqual(state.session?.ruleIds, ['r_custom'])
  assert.deepEqual(state.presets.find((preset) => preset.id === 'p_custom')?.ruleIds, ['r_custom'])
  assert.deepEqual(domain.sessions.records.get('session-legacy')?.ruleIds, ['r_custom'])
  assert.deepEqual(domain.presets.records.get('p_custom')?.ruleIds, ['r_custom'])
  assert.equal(domain.settings.builtinVersion, BUILTIN_REVISION)
  assert.equal(domain.settings.seeded, true)
  assert.deepEqual(warnings, [])
})

test('migration skips built-ins that collide with custom names and keeps references valid', async () => {
  const domain = new MemoryDomain()
  await domain.rules.put('r_writing', storedRule('r_writing', '写作风格与受众', false, 1))
  await domain.presets.put('p_before', storedPreset('p_before', '动手前', false, 1, ['r_writing']))
  domain.settings = { seeded: true, defaultPresetId: null }
  const warnings: string[] = []
  const store = new RuleStore(domain, { logger: { warn: (message) => { warnings.push(message) } }, now: () => 5000, newId: () => 'x' })
  await store.initialize()

  const state = store.getState()
  assert.equal(state.rules.filter((rule) => rule.title === '写作风格与受众').length, 1)
  assert.equal(state.rules.find((rule) => rule.title === '写作风格与受众')?.builtin, false)
  assert.ok(!state.rules.some((rule) => rule.id === 'builtin-writing-style'))
  assert.ok(!state.presets.some((preset) => preset.id === 'builtin-stage-before'))
  assert.ok(state.presets.some((preset) => preset.name === '动手前' && preset.builtin === false))
  const writingPreset = state.presets.find((preset) => preset.id === 'builtin-stage-writing')
  assert.ok(writingPreset)
  assert.ok(!writingPreset.ruleIds.includes('builtin-writing-style'))
  assert.equal(new Set(state.rules.map((rule) => rule.title)).size, state.rules.length)
  assert.equal(new Set(state.presets.map((preset) => preset.name)).size, state.presets.length)
  assert.ok(warnings.some((warning) => warning.includes('skipped built-in rule')))
  assert.ok(warnings.some((warning) => warning.includes('skipped built-in preset')))
  assert.ok(warnings.some((warning) => warning.includes('omits rules skipped')))
})
