import test from 'node:test'
import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import { BUILTIN_RULES } from '../src/builtins'
import { createWebHandlers, dispatchAction, isOwnerPeer, sessionInfoOf } from '../src/routes'
import { createStore } from './helpers'
import type { SessionLike } from '../src/routes'

const liveSession: SessionLike = {
  id: 'session-1',
  header: { id: 'session-1', parentSession: 'parent-1' },
}
const getSession = (id: string): SessionLike | undefined => (id === 'session-1' ? liveSession : undefined)

async function rejectsWithCode(promise: Promise<unknown>, code: string): Promise<void> {
  await assert.rejects(promise, (error: unknown) => {
    assert.equal((error as { code?: string }).code, code)
    return true
  })
}

class FakeResponse {
  statusCode = 200
  headers = new Map<string, string | number>()
  writableEnded = false
  headersSent = false
  body = ''

  setHeader(name: string, value: string | number): void {
    this.headers.set(name.toLowerCase(), value)
  }

  end(chunk?: unknown): void {
    this.body = chunk === undefined ? '' : String(chunk)
    this.writableEnded = true
  }
}

function postRequest(body: unknown): PassThrough {
  const stream = new PassThrough()
  Object.assign(stream, { method: 'POST', url: '/api/rule-switcher/action' })
  stream.end(JSON.stringify(body))
  return stream
}

test('session metadata carries the parent session', () => {
  assert.deepEqual(sessionInfoOf(liveSession), { id: 'session-1', parentSessionId: 'parent-1' })
  assert.deepEqual(sessionInfoOf({ id: 'plain' }), { id: 'plain', parentSessionId: undefined })
  assert.equal(sessionInfoOf(undefined), undefined)
})

test('only the owner peer passes the authorization check', () => {
  assert.equal(isOwnerPeer({ principal: { kind: 'owner' } }), true)
  assert.equal(isOwnerPeer({ principal: { kind: 'remote' } }), false)
  assert.equal(isOwnerPeer(undefined), false)
})

test('dispatch applies session rule sets and presets', async () => {
  const { store } = await createStore()
  const state = store.getState()
  const writing = state.rules.find((rule) => rule.title === '写作风格与受众')!
  const updated = await dispatchAction(store, {
    action: 'set-session-rules',
    sessionId: 'session-1',
    ruleIds: [writing.id],
  }, getSession)
  assert.deepEqual(updated.session?.ruleIds, [writing.id])
  const applied = await dispatchAction(store, {
    action: 'apply-preset-to-session',
    sessionId: 'session-1',
    presetId: 'builtin-stage-delivery',
  }, getSession)
  assert.equal(applied.session?.presetId, 'builtin-stage-delivery')
  const cleared = await dispatchAction(store, {
    action: 'apply-preset-to-session',
    sessionId: 'session-1',
    presetId: null,
  }, getSession)
  assert.deepEqual(cleared.session?.ruleIds, [])
})

test('dispatch manages rules, presets, defaults and saved session presets', async () => {
  const { store } = await createStore()
  const created = await dispatchAction(store, { action: 'create-rule', title: '我的规则', body: '正文' }, getSession)
  const rule = created.rules.find((item) => item.title === '我的规则')
  assert.ok(rule)
  const updated = await dispatchAction(store, { action: 'update-rule', id: rule.id, title: '改过的规则', body: '新正文' }, getSession)
  assert.equal(updated.rules.find((item) => item.id === rule.id)?.title, '改过的规则')
  const withPreset = await dispatchAction(store, { action: 'create-preset', name: '我的组合', ruleIds: [rule.id] }, getSession)
  const preset = withPreset.presets.find((item) => item.name === '我的组合')
  assert.ok(preset)
  const defaulted = await dispatchAction(store, { action: 'set-default', presetId: preset.id }, getSession)
  assert.equal(defaulted.defaultPresetId, preset.id)
  await dispatchAction(store, { action: 'apply-preset-to-session', sessionId: 'session-1', presetId: 'builtin-stage-writing' }, getSession)
  const saved = await dispatchAction(store, { action: 'save-session-preset', sessionId: 'session-1', name: '会话组合' }, getSession)
  const savedPreset = saved.presets.find((item) => item.name === '会话组合')
  assert.ok(savedPreset)
  assert.deepEqual(saved.session?.ruleIds, savedPreset.ruleIds)
  assert.equal(saved.session?.presetId, 'builtin-stage-writing')
  const deleted = await dispatchAction(store, { action: 'delete-preset', id: preset.id }, getSession)
  assert.equal(deleted.defaultPresetId, null)
  assert.ok(deleted.rules.some((item) => item.id === rule.id))
  const withoutRule = await dispatchAction(store, { action: 'delete-rule', id: rule.id }, getSession)
  assert.ok(!withoutRule.rules.some((item) => item.id === rule.id))
})

test('dispatch restores built-ins and rejects invalid requests', async () => {
  const { store } = await createStore()
  const first = BUILTIN_RULES[0]!
  await store.updateRule(first.id, { title: '改过', body: '改过' })
  const restored = await dispatchAction(store, { action: 'restore-builtins' }, getSession)
  assert.equal(restored.rules.find((rule) => rule.id === first.id)?.title, first.title)
  await rejectsWithCode(dispatchAction(store, { action: 'unknown-action' }, getSession), 'invalid_action')
  await rejectsWithCode(dispatchAction(store, null, getSession), 'invalid_request')
  await rejectsWithCode(dispatchAction(store, { action: 'create-rule', title: first.title, body: 'x' }, getSession), 'duplicate_rule_title')
  await rejectsWithCode(dispatchAction(store, { action: 'set-default', presetId: 'missing' }, getSession), 'preset_not_found')
  await rejectsWithCode(dispatchAction(store, { action: 'set-session-rules', sessionId: 'missing', ruleIds: [] }, getSession), 'session_not_found')
  await rejectsWithCode(dispatchAction(store, { action: 'set-session-rules', sessionId: 'session-1', ruleIds: ['missing'] }, getSession), 'rule_not_found')
})

test('state route returns state for the owner and rejects other peers', async () => {
  const { store } = await createStore()
  const handlers = createWebHandlers({ store, getSession })
  const request = { method: 'GET', url: '/api/rule-switcher/state?sessionId=session-1', resume() {} }
  const ownerResponse = new FakeResponse()
  await handlers.state(request as any, ownerResponse as any, { principal: { kind: 'owner' } })
  assert.equal(ownerResponse.statusCode, 200)
  const parsed = JSON.parse(ownerResponse.body)
  assert.equal(parsed.ok, true)
  assert.deepEqual(parsed.state.session.ruleIds, [])
  assert.equal(ownerResponse.headers.get('cache-control'), 'no-store')

  const denied = new FakeResponse()
  await handlers.state(request as any, denied as any, { principal: { kind: 'remote' } })
  assert.equal(denied.statusCode, 403)
  assert.equal(JSON.parse(denied.body).error.code, 'forbidden')

  const wrongMethod = new FakeResponse()
  await handlers.state({ method: 'POST', url: '/api/rule-switcher/state' } as any, wrongMethod as any, { principal: { kind: 'owner' } })
  assert.equal(wrongMethod.statusCode, 405)
})

test('action route parses JSON, reports errors and persists changes', async () => {
  const { store } = await createStore()
  const handlers = createWebHandlers({ store, getSession })
  const response = new FakeResponse()
  await handlers.action(postRequest({ action: 'create-rule', title: '路由规则', body: '正文' }) as any, response as any, { principal: { kind: 'owner' } })
  assert.equal(response.statusCode, 200)
  const parsed = JSON.parse(response.body)
  assert.ok(parsed.state.rules.some((rule: { title: string }) => rule.title === '路由规则'))

  const duplicate = new FakeResponse()
  await handlers.action(postRequest({ action: 'create-rule', title: '路由规则', body: '另一份' }) as any, duplicate as any, { principal: { kind: 'owner' } })
  assert.equal(duplicate.statusCode, 409)
  assert.equal(JSON.parse(duplicate.body).error.code, 'duplicate_rule_title')

  const malformedStream = new PassThrough()
  Object.assign(malformedStream, { method: 'POST', url: '/api/rule-switcher/action' })
  malformedStream.end('{broken')
  const malformed = new FakeResponse()
  await handlers.action(malformedStream as any, malformed as any, { principal: { kind: 'owner' } })
  assert.equal(malformed.statusCode, 400)
  assert.equal(JSON.parse(malformed.body).error.code, 'invalid_request')

  const denied = new FakeResponse()
  await handlers.action(postRequest({ action: 'restore-builtins' }) as any, denied as any, { principal: { kind: 'remote' } })
  assert.equal(denied.statusCode, 403)
})

test('restore conflict responses carry the conflicting custom name', async () => {
  const { store } = await createStore()
  const first = BUILTIN_RULES[0]!
  await store.deleteRule(first.id)
  await store.createRule({ title: first.title, body: 'custom rule' })
  const handlers = createWebHandlers({ store, getSession })
  const response = new FakeResponse()
  await handlers.action(
    postRequest({ action: 'restore-builtins' }) as any,
    response as any,
    { principal: { kind: 'owner' } },
  )
  assert.equal(response.statusCode, 409)
  const parsed = JSON.parse(response.body)
  assert.equal(parsed.error.code, 'builtin_conflict')
  assert.equal(parsed.error.field, 'title')
  assert.equal(parsed.error.value, first.title)
})
