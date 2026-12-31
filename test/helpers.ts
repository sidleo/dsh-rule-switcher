import type { PresetRecord, RuleRecord, SessionRecord, SettingsRecord } from '../src/protocol'
import { RuleStore, type DomainTable, type RuleSwitcherDomain, type StoreLogger } from '../src/store'

export class MemoryTable<T> implements DomainTable<T> {
  readonly records = new Map<string, T>()
  failNextPut = false

  get(key: string): T | undefined {
    return this.records.get(key)
  }

  entries(): IterableIterator<[string, T]> {
    return this.records.entries()
  }

  keys(): IterableIterator<string> {
    return this.records.keys()
  }

  async put(key: string, value: T): Promise<void> {
    if (this.failNextPut) {
      this.failNextPut = false
      throw new Error('simulated write failure')
    }
    this.records.set(key, value)
  }

  async delete(key: string): Promise<boolean> {
    return this.records.delete(key)
  }
}

export class MemoryDomain implements RuleSwitcherDomain {
  readonly rules = new MemoryTable<RuleRecord>()
  readonly presets = new MemoryTable<PresetRecord>()
  readonly sessions = new MemoryTable<SessionRecord>()
  settings: SettingsRecord = { seeded: false, defaultPresetId: null }
  closed = false
  readonly global = {
    get: (): SettingsRecord => this.settings,
    set: async (value: SettingsRecord): Promise<void> => {
      this.settings = value
    },
  }

  table(name: 'rules'): MemoryTable<RuleRecord>
  table(name: 'presets'): MemoryTable<PresetRecord>
  table(name: 'sessions'): MemoryTable<SessionRecord>
  table(name: 'rules' | 'presets' | 'sessions'): MemoryTable<RuleRecord> | MemoryTable<PresetRecord> | MemoryTable<SessionRecord> {
    if (name === 'rules') return this.rules
    if (name === 'presets') return this.presets
    return this.sessions
  }

  async close(): Promise<void> {
    this.closed = true
  }
}

export interface TestStore {
  domain: MemoryDomain
  store: RuleStore
  warnings: string[]
}

export async function createStore(): Promise<TestStore> {
  const domain = new MemoryDomain()
  const warnings: string[] = []
  let idCounter = 0
  let clock = 1_000
  const logger: StoreLogger = { warn: (message) => { warnings.push(message) } }
  const store = new RuleStore(domain, {
    logger,
    now: () => { clock += 1; return clock },
    newId: () => { idCounter += 1; return `id${idCounter}` },
  })
  await store.initialize()
  return { domain, store, warnings }
}
