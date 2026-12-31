export interface RuleRecord {
  id: string
  title: string
  category: string
  body: string
  builtin: boolean
  order: number
  createdAt: number
  updatedAt: number
}

export interface PresetRecord {
  id: string
  name: string
  description: string
  ruleIds: string[]
  builtin: boolean
  order: number
  createdAt: number
  updatedAt: number
}

export interface SessionRecord {
  ruleIds: string[]
  updatedAt: number
}

export interface SettingsRecord {
  seeded: boolean
  defaultPresetId: string | null
  builtinVersion?: number
}

export interface PublicRule {
  id: string
  title: string
  category: string
  body: string
  builtin: boolean
  order: number
}

export interface PublicPreset {
  id: string
  name: string
  description: string
  ruleIds: string[]
  builtin: boolean
  order: number
}

export interface PublicSessionState {
  ruleIds: string[]
  presetId: string | null
}

export interface PublicState {
  rules: PublicRule[]
  presets: PublicPreset[]
  defaultPresetId: string | null
  session?: PublicSessionState
}

export interface SessionInfo {
  id: string
  parentSessionId?: string
}

export interface ErrorInfo {
  code: string
  field?: string
  value?: string
}

export type StateResponse =
  | { ok: true; state: PublicState }
  | { ok: false; error: ErrorInfo }

export type Action =
  | { action: 'apply-preset-to-session'; sessionId: string; presetId: string | null }
  | { action: 'set-session-rules'; sessionId: string; ruleIds: string[] }
  | { action: 'save-session-preset'; sessionId: string; name: string; description?: string }
  | { action: 'create-rule'; title: string; category?: string; body: string }
  | { action: 'update-rule'; id: string; title: string; category?: string; body: string }
  | { action: 'delete-rule'; id: string }
  | { action: 'create-preset'; name: string; description?: string; ruleIds: string[] }
  | { action: 'update-preset'; id: string; name: string; description?: string; ruleIds: string[] }
  | { action: 'delete-preset'; id: string }
  | { action: 'set-default'; presetId: string | null }
  | { action: 'restore-builtins' }
