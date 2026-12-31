import test from 'node:test'
import assert from 'node:assert/strict'
import { BUILTIN_PRESETS, BUILTIN_RULES } from '../src/builtins'
import { renderActiveRules } from '../src/render'
import type { PublicPreset, PublicRule, SessionInfo } from '../src/protocol'
import { RuleStore } from '../src/store'
import { createStore } from './helpers'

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

test('initialize seeds the built-in rules and presets', async () => {
  const { store } = await createStore()
  const state = store.getState()
  assert.equal(state.rules.length, 9)
  assert.equal(state.presets.length, 5)
  assert.equal(state.defaultPresetId, null)
  assert.deepEqual(state.rules.map((rule) => rule.id), BUILTIN_RULES.map((rule) => rule.id))
  assert.deepEqual(state.presets.map((preset) => preset.id), BUILTIN_PRESETS.map((preset) => preset.id))
})

test('new sessions snapshot the default and later default changes only affect new sessions', async () => {
  const { store } = await createStore()
  await store.setDefault('builtin-execute')
  const sessionA: SessionInfo = { id: 'session-a' }
  const first = store.getState(sessionA)
  const expected = presetByName(store, '快速交付').ruleIds
  assert.deepEqual(first.session?.ruleIds, expected)
  assert.equal(first.session?.presetId, 'builtin-execute')
  await store.flush()

  await store.setDefault('builtin-explain')
  const again = store.getState(sessionA)
  assert.deepEqual(again.session?.ruleIds, expected)
  assert.equal(again.session?.presetId, 'builtin-execute')
  const sessionB: SessionInfo = { id: 'session-b' }
  assert.equal(store.getState(sessionB).session?.presetId, 'builtin-explain')
})

test('a preset is copied into a session and editing the preset does not change that session', async () => {
  const { store } = await createStore()
  const session: SessionInfo = { id: 'session-copy' }
  await store.applyPresetToSession(session, 'builtin-execute')
  const original = store.getState(session).session?.ruleIds
  assert.deepEqual(original, presetByName(store, '快速交付').ruleIds)

  const diverge = ruleByTitle(store, '发散探索')
  await store.updatePreset('builtin-execute', {
    name: '快速交付',
    description: 'changed',
    ruleIds: [diverge.id],
  })
  const after = store.getState(session)
  assert.deepEqual(after.session?.ruleIds, original)
  assert.notEqual(after.session?.presetId, 'builtin-execute')
  assert.equal(after.session?.presetId, null)
})

test('toggling rules changes the matching preset label', async () => {
  const { store } = await createStore()
  const session: SessionInfo = { id: 'session-toggle' }
  const explore = presetByName(store, '发散思考')
  await store.setSessionRules(session, [ruleByTitle(store, '发散探索').id])
  assert.equal(store.getState(session).session?.presetId, null)
  await store.setSessionRules(session, explore.ruleIds)
  assert.equal(store.getState(session).session?.presetId, 'builtin-explore')
  await store.setSessionRules(session, [])
  const empty = store.getState(session).session
  assert.deepEqual(empty?.ruleIds, [])
  assert.equal(empty?.presetId, null)
})

test('editing a rule body reaches every active session', async () => {
  const { store } = await createStore()
  const session: SessionInfo = { id: 'session-live' }
  await store.applyPresetToSession(session, 'builtin-explain')
  const explain = ruleByTitle(store, '讲解清楚')
  assert.match(renderActiveRules(store.getActiveRules(session)), /先用大白话/)
  await store.updateRule(explain.id, {
    title: explain.title,
    category: explain.category,
    body: '新的规则正文。',
  })
  const rendered = renderActiveRules(store.getActiveRules(session))
  assert.match(rendered, /新的规则正文。/)
  assert.doesNotMatch(rendered, /先用大白话/)
})

test('deleting a rule removes it from presets, sessions and durable records', async () => {
  const { store, domain } = await createStore()
  await store.setDefault('builtin-execute')
  const session: SessionInfo = { id: 'session-delete' }
  const incremental = ruleByTitle(store, '小步验证')
  assert.ok(store.getState(session).session?.ruleIds.includes(incremental.id))
  await store.deleteRule(incremental.id)
  const state = store.getState(session)
  assert.ok(!state.rules.some((rule) => rule.id === incremental.id))
  assert.ok(!state.session?.ruleIds.includes(incremental.id))
  for (const preset of state.presets) assert.ok(!preset.ruleIds.includes(incremental.id))
  await store.flush()
  assert.ok(!domain.sessions.records.get(session.id)?.ruleIds.includes(incremental.id))
  assert.ok(!store.getActiveRules(session).some((rule) => rule.id === incremental.id))
})

test('forks and subagents inherit the parent selection at creation', async () => {
  const { store } = await createStore()
  await store.setDefault('builtin-execute')
  const parent: SessionInfo = { id: 'parent' }
  const explain = ruleByTitle(store, '讲解清楚')
  const diverge = ruleByTitle(store, '发散探索')
  await store.setSessionRules(parent, [explain.id])
  const child: SessionInfo = { id: 'child', parentSessionId: 'parent' }
  assert.deepEqual(store.getState(child).session?.ruleIds, [explain.id])
  await store.setSessionRules(parent, [diverge.id])
  assert.deepEqual(store.getState(child).session?.ruleIds, [explain.id])
  await store.setSessionRules(parent, [])
  const emptyChild: SessionInfo = { id: 'child-empty', parentSessionId: 'parent' }
  assert.deepEqual(store.getState(emptyChild).session?.ruleIds, [])
})

test('validation rejects bad input and duplicate names', async () => {
  const { store } = await createStore()
  await rejectsWithCode(store.createRule({ title: '发散探索', body: 'x' }), 'duplicate_rule_title')
  await rejectsWithCode(store.createRule({ title: '', body: 'x' }), 'invalid_title')
  await rejectsWithCode(store.createRule({ title: '新规则', body: '   ' }), 'invalid_body_text')
  await rejectsWithCode(store.createRule({ title: '新规则', category: 'x'.repeat(21), body: 'ok' }), 'invalid_category')
  await rejectsWithCode(store.createPreset({ name: '快速交付', ruleIds: [] }), 'duplicate_preset_name')
  await rejectsWithCode(store.setSessionRules({ id: 'bad-session' }, ['missing']), 'rule_not_found')
  await rejectsWithCode(store.updateRule('missing', { title: 'a', body: 'b' }), 'rule_not_found')
  await rejectsWithCode(store.deletePreset('missing'), 'preset_not_found')
})

test('deleting the default preset clears the default', async () => {
  const { store } = await createStore()
  await store.setDefault('builtin-explain')
  assert.equal(store.getState().defaultPresetId, 'builtin-explain')
  await store.deletePreset('builtin-explain')
  assert.equal(store.getState().defaultPresetId, null)
})

test('saveSessionAsPreset stores the current rule set as a reusable preset', async () => {
  const { store } = await createStore()
  const session: SessionInfo = { id: 'session-save' }
  const ruleIds = [ruleByTitle(store, '发散探索').id, ruleByTitle(store, '讲解清楚').id]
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
  const diverge = ruleByTitle(store, '发散探索')
  const verify = ruleByTitle(store, '严格自检')
  const explore = presetByName(store, '发散思考')
  await store.updateRule(diverge.id, { title: '改过的发散', category: diverge.category, body: '改过的正文' })
  await store.deleteRule(verify.id)
  await store.updatePreset(explore.id, { name: '改过的组合', description: 'changed', ruleIds: [diverge.id] })
  await store.createRule({ title: '自定义规则', body: '自定义正文' })
  await store.createPreset({ name: '自定义组合', ruleIds: [diverge.id] })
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
  await store.deleteRule('builtin-diverge')
  await store.createRule({ title: '发散探索', body: 'custom' })
  await rejectsWithCode(store.restoreBuiltins(), 'builtin_conflict')
})

test('a failed session write rolls back the in-memory selection', async () => {
  const { store, domain } = await createStore()
  const session: SessionInfo = { id: 'session-fail' }
  const initial = store.getState(session).session?.ruleIds ?? []
  await store.flush()
  domain.sessions.failNextPut = true
  const diverge = ruleByTitle(store, '发散探索')
  await rejectsWithCode(store.setSessionRules(session, [diverge.id]), 'write_failed')
  assert.deepEqual(store.getState(session).session?.ruleIds, initial)
  await store.flush()
})

test('public state arrays are copies and cannot mutate stored records', async () => {
  const { store } = await createStore()
  const session: SessionInfo = { id: 'session-copy' }
  await store.setSessionRules(session, ['builtin-diverge'])
  const first = store.getState(session)
  assert.ok(first.session)
  first.session.ruleIds.push('builtin-explain')
  first.rules[0]!.title = 'mutated'
  const explore = first.presets.find((preset) => preset.id === 'builtin-explore')
  assert.ok(explore)
  explore.name = 'mutated'
  explore.ruleIds.push('builtin-explain')
  const second = store.getState(session)
  assert.deepEqual(second.session?.ruleIds, ['builtin-diverge'])
  assert.equal(second.rules[0]?.title, '发散探索')
  const intact = second.presets.find((preset) => preset.id === 'builtin-explore')
  assert.equal(intact?.name, '发散思考')
  assert.deepEqual(intact?.ruleIds, ['builtin-diverge', 'builtin-judge'])
})

test('sessions and settings survive reopening the same domain', async () => {
  const { store, domain } = await createStore()
  await store.setDefault('builtin-explain')
  const session: SessionInfo = { id: 'session-reopen' }
  const diverge = ruleByTitle(store, '发散探索')
  await store.setSessionRules(session, [diverge.id])
  await store.flush()
  const reopened = new RuleStore(domain, { now: () => Date.now(), newId: () => 'reopen' })
  await reopened.initialize()
  const state = reopened.getState(session)
  assert.deepEqual(state.session?.ruleIds, [diverge.id])
  assert.equal(state.defaultPresetId, 'builtin-explain')
  assert.equal(state.rules.length, 9)
})
