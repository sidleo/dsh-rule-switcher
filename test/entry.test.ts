import test from 'node:test'
import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import { apply } from '../src/index'
import { MemoryDomain } from './helpers'

class FakeResponse {
  statusCode = 200
  writableEnded = false
  headersSent = false
  body = ''

  setHeader(): void {}

  end(chunk?: unknown): void {
    this.body = chunk === undefined ? '' : String(chunk)
    this.writableEnded = true
  }
}

test('apply registers the prompt section and routes, renders changes, and cleans up', async () => {
  const domain = new MemoryDomain()
  const effects: Array<() => unknown> = []
  const routes = new Map<string, { handler: (...args: any[]) => unknown }>()
  let section: any
  let sectionDisposed = false

  const fakeEffect = (fn: () => unknown): void => {
    const dispose = fn()
    if (typeof dispose === 'function') effects.push(dispose as () => unknown)
  }
  const scoped = {
    webServer: {
      register(route: { path: string; handler: (...args: any[]) => unknown }) {
        routes.set(route.path, route)
        return () => { routes.delete(route.path) }
      },
    },
    effect: fakeEffect,
  }
  const ctx = {
    storageDomain: { open: async () => domain },
    systemPrompt: {
      getSectionOrder(name: string): number {
        assert.equal(name, 'DEPLOYMENT_PERSONA_SUFFIX')
        return 10_200
      },
      section(config: any) {
        section = config
        return () => { sectionDisposed = true }
      },
    },
    sessions: {
      get: (id: string) => (id === 'session-1' ? { id: 'session-1', header: { id: 'session-1' } } : undefined),
    },
    effect: fakeEffect,
    inject(services: string[], callback: (scopedCtx: any) => void): void {
      assert.deepEqual(services, ['webServer'])
      callback(scoped)
    },
    logger: { warn: () => {} },
  }
  await apply(ctx as any)

  assert.ok(section)
  assert.equal(section.name, 'rule-switcher:active')
  assert.equal(section.order, 10_300)
  assert.equal(section.interpolate, false)
  assert.match(section.replacement, /no longer apply/)
  assert.deepEqual([...routes.keys()].sort(), [
    '/api/rule-switcher/action',
    '/api/rule-switcher/state',
  ])
  const session = { id: 'session-1', header: { id: 'session-1' } }
  assert.equal(section.text({ session }), '')

  const actionStream = new PassThrough()
  Object.assign(actionStream, {
    method: 'POST',
    url: '/api/rule-switcher/action',
  })
  actionStream.end(JSON.stringify({
    action: 'set-session-rules',
    sessionId: 'session-1',
    ruleIds: ['builtin-writing-style'],
  }))
  const actionResponse = new FakeResponse()
  await routes.get('/api/rule-switcher/action')!.handler(
    actionStream,
    actionResponse,
    { principal: { kind: 'owner' } },
  )
  assert.equal(actionResponse.statusCode, 200)
  const rendered = section.text({ session })
  assert.match(rendered, /### 写作风格与受众/)
  assert.match(rendered, /不用对比式框架/)

  const stateRequest = { method: 'GET', url: '/api/rule-switcher/state?sessionId=session-1', resume() {} }
  const stateResponse = new FakeResponse()
  await routes.get('/api/rule-switcher/state')!.handler(
    stateRequest,
    stateResponse,
    { principal: { kind: 'owner' } },
  )
  const parsed = JSON.parse(stateResponse.body)
  assert.deepEqual(parsed.state.session.ruleIds, ['builtin-writing-style'])

  const denied = new FakeResponse()
  await routes.get('/api/rule-switcher/state')!.handler(
    stateRequest,
    denied,
    { principal: { kind: 'remote' } },
  )
  assert.equal(denied.statusCode, 403)

  for (const dispose of effects.reverse()) await dispose()
  assert.equal(sectionDisposed, true)
  assert.equal(routes.size, 0)
  assert.equal(domain.closed, true)
})
