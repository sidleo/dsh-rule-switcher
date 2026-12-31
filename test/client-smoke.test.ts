import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

test('built client bundle registers the composer switcher and settings section', () => {
  const code = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  let definition: { id: string; factory: (require: (id: string) => unknown) => any } | undefined
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(def: { id: string; factory: (require: (id: string) => unknown) => any }) {
          definition = def
        },
      },
    },
  }
  runInNewContext(code, sandbox, { filename: 'client.js' })
  assert.ok(definition)
  assert.equal(definition.id, '@sidleo3/dsh-rule-switcher')

  const fakeReact = {
    createElement: () => null,
    useState: (value: unknown) => [value, () => {}],
    useRef: (value: unknown) => ({ current: value }),
    useEffect: () => {},
    useLayoutEffect: () => {},
    useCallback: (fn: unknown) => fn,
    useMemo: (fn: () => unknown) => fn(),
    useId: () => ':r0:',
    useSyncExternalStore: (_subscribe: unknown, get: () => unknown) => get(),
  }
  const loaded = definition.factory((id: string) => {
    if (id === 'react') return fakeReact
    throw new Error(`unexpected client module: ${id}`)
  })
  assert.equal(typeof loaded.apply, 'function')
  assert.deepEqual(Array.from(loaded.inject), ['slots', 'locale'])

  const calls: Array<{ type: string; key?: string; options?: any; component?: unknown }> = []
  const fakeCtx = {
    slots: {
      inject: (key: string, callback: () => unknown) => {
        calls.push({ type: 'inject', key })
        callback()
        return () => {}
      },
      register: (options: any, component: unknown) => {
        calls.push({ type: 'register', options, component })
        return () => {}
      },
    },
    locale: {
      getLocale: () => ({ active: 'zh', revision: 1 }),
      getSnapshot: () => ({ active: 'zh', revision: 1 }),
      subscribe: () => () => {},
    },
  }
  loaded.apply(fakeCtx)
  const composer = calls.find((call) => call.type === 'register' && call.options.name === 'conversation.input.left')
  const settings = calls.find((call) => call.type === 'register' && call.options.name === 'settings.section')
  assert.ok(composer)
  assert.equal(composer.options.id, 'rule-switcher')
  assert.equal(composer.options.order, 10)
  assert.ok(settings)
  assert.equal(settings.options.id, 'rule-switcher')
  assert.equal(settings.options.order, 66)
  assert.equal(settings.options.label(), '规则切换')
})
