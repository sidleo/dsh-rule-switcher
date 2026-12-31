import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { BUILTIN_PRESETS, BUILTIN_REVISION, BUILTIN_RULES } from './builtins'
import { RuleSwitcherError } from './errors'
import type {
  PresetRecord,
  PublicPreset,
  PublicRule,
  PublicState,
  RuleRecord,
  SessionInfo,
  SessionRecord,
  SettingsRecord,
} from './protocol'

const MAX_TITLE_LENGTH = 60
const MAX_CATEGORY_LENGTH = 20
const MAX_BODY_LENGTH = 16_000
const MAX_NAME_LENGTH = 60
const MAX_DESCRIPTION_LENGTH = 300
const DEFAULT_CATEGORY = '通用'

const ruleSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string(),
  body: z.string(),
  builtin: z.boolean(),
  order: z.number(),
  createdAt: z.number(),
  updatedAt: z.number(),
})

const presetSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  ruleIds: z.array(z.string()),
  builtin: z.boolean(),
  order: z.number(),
  createdAt: z.number(),
  updatedAt: z.number(),
})

const sessionSchema = z.object({
  ruleIds: z.array(z.string()),
  updatedAt: z.number(),
})

const settingsSchema = z.object({
  seeded: z.boolean(),
  defaultPresetId: z.string().nullable(),
  builtinVersion: z.number().int().nonnegative().optional(),
})

/** DSH storage domain declaration for the rule library and per-session selections. */
export const ruleSwitcherDomain = {
  name: 'rule_switcher',
  version: 1,
  tables: {
    rules: { valueSchema: ruleSchema },
    presets: { valueSchema: presetSchema },
    sessions: { valueSchema: sessionSchema },
  },
  global: {
    schema: settingsSchema,
    initial: { seeded: false, defaultPresetId: null, builtinVersion: 0 },
  },
}

export interface DomainTable<T> {
  get(key: string): T | undefined
  entries(): IterableIterator<[string, T]>
  keys(): IterableIterator<string>
  put(key: string, value: T): Promise<void>
  delete(key: string): Promise<boolean>
}

export interface RuleSwitcherDomain {
  table(name: 'rules'): DomainTable<RuleRecord>
  table(name: 'presets'): DomainTable<PresetRecord>
  table(name: 'sessions'): DomainTable<SessionRecord>
  readonly global: {
    get(): SettingsRecord
    set(value: SettingsRecord): Promise<void>
  }
  close(): Promise<void>
}

export interface StoreLogger {
  warn?(message: string): void
}

export interface RuleStoreOptions {
  logger?: StoreLogger
  now?: () => number
  newId?: () => string
}

export interface RuleInput {
  title: string
  category?: string | null
  body: string
}

export interface PresetInput {
  name: string
  description?: string | null
  ruleIds: string[]
}

function compareRules(a: RuleRecord, b: RuleRecord): number {
  return a.order - b.order || a.createdAt - b.createdAt || a.id.localeCompare(b.id)
}

function comparePresets(a: PresetRecord, b: PresetRecord): number {
  return a.order - b.order || a.createdAt - b.createdAt || a.id.localeCompare(b.id)
}

function normalizeSingleLine(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

function normalizeMultiline(value: string): string {
  return value.replace(/\r\n?/g, '\n').trim()
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export class RuleStore {
  private readonly rulesTable: DomainTable<RuleRecord>
  private readonly presetsTable: DomainTable<PresetRecord>
  private readonly sessionsTable: DomainTable<SessionRecord>
  private readonly global: RuleSwitcherDomain['global']
  private readonly sessionCache = new Map<string, string[]>()
  private readonly logger?: StoreLogger
  private readonly now: () => number
  private readonly makeId: () => string
  private persistTail: Promise<void> = Promise.resolve()
  private disposed = false

  constructor(domain: RuleSwitcherDomain, options: RuleStoreOptions = {}) {
    this.rulesTable = domain.table('rules')
    this.presetsTable = domain.table('presets')
    this.sessionsTable = domain.table('sessions')
    this.global = domain.global
    this.logger = options.logger
    this.now = options.now ?? (() => Date.now())
    this.makeId = options.newId ?? randomUUID
  }

  async initialize(): Promise<void> {
    const settings = this.global.get()
    if (!settings.seeded) {
      await this.seedBuiltins(settings)
    } else if ((settings.builtinVersion ?? 1) < BUILTIN_REVISION) {
      await this.migrateBuiltins(settings)
    }
    for (const [sessionId, record] of this.sessionsTable.entries()) {
      this.sessionCache.set(sessionId, this.canonicalRuleIds(record.ruleIds, false))
    }
  }

  private async seedBuiltins(settings: SettingsRecord): Promise<void> {
    const now = this.now()
    await this.writeBuiltinCatalog(now)
    await this.global.set({ ...settings, seeded: true, builtinVersion: BUILTIN_REVISION })
  }

  private async writeBuiltinCatalog(now: number): Promise<void> {
    for (const [ruleId, rule] of [...this.rulesTable.entries()]) {
      if (rule.builtin) await this.rulesTable.delete(ruleId)
    }
    for (const [presetId, preset] of [...this.presetsTable.entries()]) {
      if (preset.builtin) await this.presetsTable.delete(presetId)
    }
    const customRuleTitles = new Set(
      [...this.rulesTable.entries()]
        .filter(([, rule]) => !rule.builtin)
        .map(([, rule]) => rule.title.toLowerCase()),
    )
    const availableRuleIds = new Set<string>()
    for (const rule of BUILTIN_RULES) {
      if (customRuleTitles.has(rule.title.toLowerCase())) {
        this.logger?.warn?.(`[rule-switcher] skipped built-in rule "${rule.title}" because a custom rule uses this title`)
        continue
      }
      await this.rulesTable.put(rule.id, { ...rule, builtin: true, createdAt: now, updatedAt: now })
      availableRuleIds.add(rule.id)
    }
    const customPresetNames = new Set(
      [...this.presetsTable.entries()]
        .filter(([, preset]) => !preset.builtin)
        .map(([, preset]) => preset.name.toLowerCase()),
    )
    for (const preset of BUILTIN_PRESETS) {
      if (customPresetNames.has(preset.name.toLowerCase())) {
        this.logger?.warn?.(`[rule-switcher] skipped built-in preset "${preset.name}" because a custom preset uses this name`)
        continue
      }
      const ruleIds = preset.ruleIds.filter((ruleId) => availableRuleIds.has(ruleId))
      if (ruleIds.length === 0) {
        this.logger?.warn?.(`[rule-switcher] skipped built-in preset "${preset.name}" because none of its rules could be added`)
        continue
      }
      if (ruleIds.length !== preset.ruleIds.length) {
        this.logger?.warn?.(`[rule-switcher] built-in preset "${preset.name}" omits rules skipped by title conflicts`)
      }
      await this.presetsTable.put(preset.id, { ...preset, ruleIds, builtin: true, createdAt: now, updatedAt: now })
    }
  }

  private async migrateBuiltins(settings: SettingsRecord): Promise<void> {
    const now = this.now()
    await this.writeBuiltinCatalog(now)
    const existingRuleIds = new Set(this.rulesTable.keys())
    for (const [presetId, preset] of [...this.presetsTable.entries()]) {
      if (preset.builtin) continue
      const ruleIds = preset.ruleIds.filter((ruleId) => existingRuleIds.has(ruleId))
      if (ruleIds.length !== preset.ruleIds.length) {
        await this.presetsTable.put(presetId, { ...preset, ruleIds, updatedAt: now })
      }
    }
    for (const [sessionId, session] of [...this.sessionsTable.entries()]) {
      const ruleIds = session.ruleIds.filter((ruleId) => existingRuleIds.has(ruleId))
      if (ruleIds.length !== session.ruleIds.length) {
        await this.sessionsTable.put(sessionId, { ruleIds, updatedAt: now })
      }
    }
    const defaultPresetId = settings.defaultPresetId !== null && this.presetsTable.get(settings.defaultPresetId) === undefined
      ? null
      : settings.defaultPresetId
    await this.global.set({ ...settings, seeded: true, builtinVersion: BUILTIN_REVISION, defaultPresetId })
  }

  private sortedRules(): RuleRecord[] {
    return [...this.rulesTable.entries()].map(([, rule]) => rule).sort(compareRules)
  }

  private sortedPresets(): PresetRecord[] {
    return [...this.presetsTable.entries()].map(([, preset]) => preset).sort(comparePresets)
  }

  private canonicalRuleIds(ruleIds: readonly string[], strict: boolean): string[] {
    const wanted = new Set(ruleIds)
    if (strict) {
      const existing = new Set(this.rulesTable.keys())
      for (const id of wanted) {
        if (!existing.has(id)) {
          throw new RuleSwitcherError('rule_not_found', `Unknown rule: ${id}`, 'ruleIds')
        }
      }
    }
    return this.sortedRules().map(rule => rule.id).filter(id => wanted.has(id))
  }

  private normalizeRuleIdInput(value: unknown): string[] {
    if (!Array.isArray(value) || value.some((id) => typeof id !== 'string')) {
      throw new RuleSwitcherError('invalid_rule_ids', 'ruleIds must be an array of strings', 'ruleIds')
    }
    return this.canonicalRuleIds(value as string[], true)
  }

  private normalizeTitle(value: unknown): string {
    if (typeof value !== 'string') {
      throw new RuleSwitcherError('invalid_title', 'title must be a string', 'title')
    }
    const title = normalizeSingleLine(value)
    if (title.length === 0) throw new RuleSwitcherError('invalid_title', 'title is required', 'title')
    if (title.length > MAX_TITLE_LENGTH) {
      throw new RuleSwitcherError('invalid_title', `title must be at most ${MAX_TITLE_LENGTH} characters`, 'title')
    }
    return title
  }

  private normalizeCategory(value: unknown): string {
    if (value === undefined || value === null) return DEFAULT_CATEGORY
    if (typeof value !== 'string') {
      throw new RuleSwitcherError('invalid_category', 'category must be a string', 'category')
    }
    const category = normalizeSingleLine(value)
    if (category.length === 0) return DEFAULT_CATEGORY
    if (category.length > MAX_CATEGORY_LENGTH) {
      throw new RuleSwitcherError('invalid_category', `category must be at most ${MAX_CATEGORY_LENGTH} characters`, 'category')
    }
    return category
  }

  private normalizeBody(value: unknown): string {
    if (typeof value !== 'string') {
      throw new RuleSwitcherError('invalid_body_text', 'body must be a string', 'body')
    }
    const body = normalizeMultiline(value)
    if (body.length === 0) {
      throw new RuleSwitcherError('invalid_body_text', 'body is required', 'body')
    }
    if (body.length > MAX_BODY_LENGTH) {
      throw new RuleSwitcherError('invalid_body_text', `body must be at most ${MAX_BODY_LENGTH} characters`, 'body')
    }
    return body
  }

  private normalizeName(value: unknown): string {
    if (typeof value !== 'string') {
      throw new RuleSwitcherError('invalid_name', 'name must be a string', 'name')
    }
    const name = normalizeSingleLine(value)
    if (name.length === 0) throw new RuleSwitcherError('invalid_name', 'name is required', 'name')
    if (name.length > MAX_NAME_LENGTH) {
      throw new RuleSwitcherError('invalid_name', `name must be at most ${MAX_NAME_LENGTH} characters`, 'name')
    }
    return name
  }

  private normalizeDescription(value: unknown): string {
    if (value === undefined || value === null) return ''
    if (typeof value !== 'string') {
      throw new RuleSwitcherError('invalid_description', 'description must be a string', 'description')
    }
    const description = normalizeMultiline(value)
    if (description.length > MAX_DESCRIPTION_LENGTH) {
      throw new RuleSwitcherError(
        'invalid_description',
        `description must be at most ${MAX_DESCRIPTION_LENGTH} characters`,
        'description',
      )
    }
    return description
  }

  private assertUniqueRuleTitle(title: string, exceptId?: string): void {
    const normalized = title.toLowerCase()
    for (const rule of this.sortedRules()) {
      if (rule.id !== exceptId && rule.title.toLowerCase() === normalized) {
        throw new RuleSwitcherError('duplicate_rule_title', `A rule named "${title}" already exists`, 'title')
      }
    }
  }

  private assertUniquePresetName(name: string, exceptId?: string): void {
    const normalized = name.toLowerCase()
    for (const preset of this.sortedPresets()) {
      if (preset.id !== exceptId && preset.name.toLowerCase() === normalized) {
        throw new RuleSwitcherError('duplicate_preset_name', `A preset named "${name}" already exists`, 'name')
      }
    }
  }

  private currentDefaultPresetId(presets: readonly PresetRecord[]): string | null {
    const presetId = this.global.get().defaultPresetId
    if (presetId === null) return null
    return presets.some((preset) => preset.id === presetId) ? presetId : null
  }

  private defaultRuleIds(): string[] {
    const presetId = this.global.get().defaultPresetId
    if (presetId === null) return []
    const preset = this.presetsTable.get(presetId)
    return preset === undefined ? [] : this.canonicalRuleIds(preset.ruleIds, false)
  }

  private readSessionRuleIds(sessionId: string): string[] | undefined {
    const cached = this.sessionCache.get(sessionId)
    if (cached !== undefined) return cached
    const stored = this.sessionsTable.get(sessionId)
    if (stored === undefined) return undefined
    const ruleIds = this.canonicalRuleIds(stored.ruleIds, false)
    this.sessionCache.set(sessionId, ruleIds)
    return ruleIds
  }

  private resolveSessionRuleIds(session: SessionInfo): string[] {
    const cached = this.sessionCache.get(session.id)
    if (cached !== undefined) return cached
    const stored = this.readSessionRuleIds(session.id)
    if (stored !== undefined) return stored

    let ruleIds: string[]
    const parent = session.parentSessionId === undefined
      ? undefined
      : this.readSessionRuleIds(session.parentSessionId)
    if (parent !== undefined) {
      ruleIds = [...parent]
    } else {
      ruleIds = this.defaultRuleIds()
    }
    this.sessionCache.set(session.id, ruleIds)
    if (!this.disposed) {
      void this.queueSessionPersist(session.id).catch((error) => {
        this.logger?.warn?.(`[rule-switcher] could not persist the initial selection for session ${session.id}: ${errorText(error)}`)
      })
    }
    return ruleIds
  }

  private queueSessionPersist(sessionId: string): Promise<void> {
    const task = async (): Promise<void> => {
      const ruleIds = this.sessionCache.get(sessionId)
      if (ruleIds === undefined) return
      await this.sessionsTable.put(sessionId, { ruleIds: [...ruleIds], updatedAt: this.now() })
    }
    const next = this.persistTail.then(task, task)
    this.persistTail = next.then(() => undefined, () => undefined)
    return next
  }

  async flush(): Promise<void> {
    await this.persistTail
  }

  dispose(): void {
    this.disposed = true
  }

  getState(session?: SessionInfo): PublicState {
    const rules = this.sortedRules()
    const presets = this.sortedPresets()
    const publicRules: PublicRule[] = rules.map((rule) => ({
      id: rule.id,
      title: rule.title,
      category: rule.category,
      body: rule.body,
      builtin: rule.builtin,
      order: rule.order,
    }))
    const publicPresets: PublicPreset[] = presets.map((preset) => ({
      id: preset.id,
      name: preset.name,
      description: preset.description,
      ruleIds: this.canonicalRuleIds(preset.ruleIds, false),
      builtin: preset.builtin,
      order: preset.order,
    }))
    const state: PublicState = {
      rules: publicRules,
      presets: publicPresets,
      defaultPresetId: this.currentDefaultPresetId(presets),
    }
    if (session !== undefined) {
      const ruleIds = this.resolveSessionRuleIds(session)
      state.session = {
        ruleIds: [...ruleIds],
        presetId: this.matchingPresetId(ruleIds, publicPresets),
      }
    }
    return state
  }

  private matchingPresetId(ruleIds: readonly string[], presets: readonly PublicPreset[]): string | null {
    if (ruleIds.length === 0) return null
    for (const preset of presets) {
      if (preset.ruleIds.length !== ruleIds.length) continue
      let equal = true
      for (let index = 0; index < ruleIds.length; index += 1) {
        if (ruleIds[index] !== preset.ruleIds[index]) {
          equal = false
          break
        }
      }
      if (equal) return preset.id
    }
    return null
  }

  getActiveRules(session: SessionInfo): RuleRecord[] {
    const active = new Set(this.resolveSessionRuleIds(session))
    return this.sortedRules().filter((rule) => active.has(rule.id))
  }

  async setSessionRules(session: SessionInfo, ruleIds: string[]): Promise<string[]> {
    const next = this.normalizeRuleIdInput(ruleIds)
    const previous = this.readSessionRuleIds(session.id)
    this.sessionCache.set(session.id, next)
    try {
      await this.queueSessionPersist(session.id)
    } catch (error) {
      if (this.sessionCache.get(session.id) === next) {
        if (previous === undefined) this.sessionCache.delete(session.id)
        else this.sessionCache.set(session.id, previous)
      }
      throw new RuleSwitcherError('write_failed', `Could not persist the session rules: ${errorText(error)}`)
    }
    return next
  }

  async applyPresetToSession(session: SessionInfo, presetId: string | null): Promise<void> {
    if (presetId === null) {
      await this.setSessionRules(session, [])
      return
    }
    if (typeof presetId !== 'string') {
      throw new RuleSwitcherError('invalid_request', 'presetId must be a string or null', 'presetId')
    }
    const preset = this.presetsTable.get(presetId)
    if (preset === undefined) {
      throw new RuleSwitcherError('preset_not_found', `Unknown preset: ${presetId}`, 'presetId')
    }
    await this.setSessionRules(session, preset.ruleIds)
  }

  async createRule(input: RuleInput): Promise<RuleRecord> {
    const title = this.normalizeTitle(input.title)
    const category = this.normalizeCategory(input.category)
    const body = this.normalizeBody(input.body)
    this.assertUniqueRuleTitle(title)
    const now = this.now()
    const maxOrder = this.sortedRules().reduce((max, rule) => Math.max(max, rule.order), 0)
    const rule: RuleRecord = {
      id: `r_${this.makeId()}`,
      title,
      category,
      body,
      builtin: false,
      order: maxOrder + 10,
      createdAt: now,
      updatedAt: now,
    }
    await this.rulesTable.put(rule.id, rule)
    return rule
  }

  async updateRule(id: string, input: RuleInput): Promise<RuleRecord> {
    const existing = this.rulesTable.get(id)
    if (existing === undefined) {
      throw new RuleSwitcherError('rule_not_found', `Unknown rule: ${id}`, 'id')
    }
    const title = this.normalizeTitle(input.title)
    const category = this.normalizeCategory(input.category)
    const body = this.normalizeBody(input.body)
    this.assertUniqueRuleTitle(title, id)
    const rule: RuleRecord = {
      ...existing,
      title,
      category,
      body,
      updatedAt: this.now(),
    }
    await this.rulesTable.put(id, rule)
    return rule
  }

  async deleteRule(id: string): Promise<void> {
    const rule = this.rulesTable.get(id)
    if (rule === undefined) {
      throw new RuleSwitcherError('rule_not_found', `Unknown rule: ${id}`, 'id')
    }
    const now = this.now()
    for (const [presetId, preset] of [...this.presetsTable.entries()]) {
      if (!preset.ruleIds.includes(id)) continue
      const ruleIds = this.canonicalRuleIds(preset.ruleIds.filter((ruleId) => ruleId !== id), false)
      await this.presetsTable.put(presetId, { ...preset, ruleIds, updatedAt: now })
    }
    const sessionIds = new Set([...this.sessionsTable.keys(), ...this.sessionCache.keys()])
    for (const sessionId of sessionIds) {
      const current = this.readSessionRuleIds(sessionId)
      if (current === undefined || !current.includes(id)) continue
      const ruleIds = this.canonicalRuleIds(current.filter((ruleId) => ruleId !== id), false)
      this.sessionCache.set(sessionId, ruleIds)
      await this.queueSessionPersist(sessionId)
    }
    await this.rulesTable.delete(id)
  }

  async createPreset(input: PresetInput): Promise<PresetRecord> {
    const name = this.normalizeName(input.name)
    const description = this.normalizeDescription(input.description)
    const ruleIds = this.normalizeRuleIdInput(input.ruleIds)
    this.assertUniquePresetName(name)
    const now = this.now()
    const maxOrder = this.sortedPresets().reduce((max, preset) => Math.max(max, preset.order), 0)
    const preset: PresetRecord = {
      id: `p_${this.makeId()}`,
      name,
      description,
      ruleIds,
      builtin: false,
      order: maxOrder + 10,
      createdAt: now,
      updatedAt: now,
    }
    await this.presetsTable.put(preset.id, preset)
    return preset
  }

  async updatePreset(id: string, input: PresetInput): Promise<PresetRecord> {
    const existing = this.presetsTable.get(id)
    if (existing === undefined) {
      throw new RuleSwitcherError('preset_not_found', `Unknown preset: ${id}`, 'id')
    }
    const name = this.normalizeName(input.name)
    const description = this.normalizeDescription(input.description)
    const ruleIds = this.normalizeRuleIdInput(input.ruleIds)
    this.assertUniquePresetName(name, id)
    const preset: PresetRecord = {
      ...existing,
      name,
      description,
      ruleIds,
      updatedAt: this.now(),
    }
    await this.presetsTable.put(id, preset)
    return preset
  }

  async deletePreset(id: string): Promise<void> {
    const preset = this.presetsTable.get(id)
    if (preset === undefined) {
      throw new RuleSwitcherError('preset_not_found', `Unknown preset: ${id}`, 'id')
    }
    const settings = this.global.get()
    if (settings.defaultPresetId === id) {
      await this.global.set({ ...settings, defaultPresetId: null })
    }
    await this.presetsTable.delete(id)
  }

  async saveSessionAsPreset(session: SessionInfo, name: string, description?: string | null): Promise<PresetRecord> {
    const ruleIds = this.resolveSessionRuleIds(session)
    return this.createPreset({ name, description, ruleIds })
  }

  async setDefault(presetId: string | null): Promise<void> {
    if (presetId !== null) {
      if (typeof presetId !== 'string') {
        throw new RuleSwitcherError('invalid_request', 'presetId must be a string or null', 'presetId')
      }
      if (this.presetsTable.get(presetId) === undefined) {
        throw new RuleSwitcherError('preset_not_found', `Unknown preset: ${presetId}`, 'presetId')
      }
    }
    const settings = this.global.get()
    await this.global.set({ ...settings, defaultPresetId: presetId })
  }

  async restoreBuiltins(): Promise<void> {
    const now = this.now()
    const existingRules = new Map(this.rulesTable.entries())
    const desiredRules = BUILTIN_RULES.map((rule): RuleRecord => {
      const existing = existingRules.get(rule.id)
      return {
        ...rule,
        builtin: true,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      }
    })
    const desiredPresets = BUILTIN_PRESETS.map((preset): PresetRecord => {
      const existing = this.presetsTable.get(preset.id)
      return {
        ...preset,
        builtin: true,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      }
    })
    for (const desired of desiredRules) {
      const normalized = desired.title.toLowerCase()
      for (const [ruleId, existing] of existingRules) {
        if (ruleId === desired.id || existing.builtin) continue
        if (existing.title.toLowerCase() === normalized) {
          throw new RuleSwitcherError('builtin_conflict', `Custom rule "${existing.title}" conflicts with a built-in title`, 'title', existing.title)
        }
      }
    }
    const existingPresets = new Map(this.presetsTable.entries())
    for (const desired of desiredPresets) {
      const normalized = desired.name.toLowerCase()
      for (const [presetId, existing] of existingPresets) {
        if (presetId === desired.id || existing.builtin) continue
        if (existing.name.toLowerCase() === normalized) {
          throw new RuleSwitcherError('builtin_conflict', `Custom preset "${existing.name}" conflicts with a built-in name`, 'name', existing.name)
        }
      }
    }
    for (const rule of desiredRules) {
      await this.rulesTable.put(rule.id, rule)
    }
    for (const preset of desiredPresets) {
      await this.presetsTable.put(preset.id, preset)
    }
  }
}
