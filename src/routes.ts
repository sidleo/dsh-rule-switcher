import type { IncomingMessage, ServerResponse } from 'node:http'
import { RuleSwitcherError } from './errors'
import type { PublicState, SessionInfo, StateResponse } from './protocol'
import type { RuleStore } from './store'

const MAX_BODY_BYTES = 256 * 1024

export interface SessionLike {
  id?: unknown
  header?: {
    id?: unknown
    parentSession?: unknown
  }
}

export type SessionLookup = (sessionId: string) => SessionLike | undefined

export interface RouteLogger {
  warn?(message: string): void
}

export interface WebHandlerOptions {
  store: RuleStore
  getSession: SessionLookup
  logger?: RouteLogger
}

export interface WebHandlers {
  state: (req: IncomingMessage, res: ServerResponse, peer?: unknown) => Promise<void>
  action: (req: IncomingMessage, res: ServerResponse, peer?: unknown) => Promise<void>
}

interface PeerLike {
  principal?: {
    kind?: unknown
  }
}

export function isOwnerPeer(peer: unknown): boolean {
  return (peer as PeerLike | undefined)?.principal?.kind === 'owner'
}

export function sessionInfoOf(session: SessionLike | undefined): SessionInfo | undefined {
  if (session === undefined) return undefined
  const id = typeof session.id === 'string'
    ? session.id
    : typeof session.header?.id === 'string'
      ? session.header.id
      : undefined
  if (id === undefined || id.length === 0) return undefined
  const parent = session.header?.parentSession
  return { id, parentSessionId: typeof parent === 'string' ? parent : undefined }
}

function requireSession(getSession: SessionLookup, rawId: unknown): SessionInfo {
  if (typeof rawId !== 'string' || rawId.length === 0) {
    throw new RuleSwitcherError('invalid_request', 'sessionId must be a non-empty string', 'sessionId')
  }
  const info = sessionInfoOf(getSession(rawId))
  if (info === undefined) {
    throw new RuleSwitcherError('session_not_found', 'The session is not available', 'sessionId')
  }
  return info
}

function requireActionId(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new RuleSwitcherError('invalid_request', 'id must be a non-empty string', 'id')
  }
  return value
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new RuleSwitcherError('invalid_request', 'The request body must be a JSON object')
  }
  return value as Record<string, unknown>
}

/** Validate and apply one Client action, returning the resulting public state. */
export async function dispatchAction(
  store: RuleStore,
  rawInput: unknown,
  getSession: SessionLookup,
): Promise<PublicState> {
  const input = asRecord(rawInput)
  if (typeof input.action !== 'string') {
    throw new RuleSwitcherError('invalid_action', 'action must be a string', 'action')
  }
  switch (input.action) {
    case 'apply-preset-to-session': {
      const session = requireSession(getSession, input.sessionId)
      const presetId = input.presetId
      if (presetId !== null && typeof presetId !== 'string') {
        throw new RuleSwitcherError('invalid_request', 'presetId must be a string or null', 'presetId')
      }
      await store.applyPresetToSession(session, presetId)
      return store.getState(session)
    }
    case 'set-session-rules': {
      const session = requireSession(getSession, input.sessionId)
      if (!Array.isArray(input.ruleIds)) {
        throw new RuleSwitcherError('invalid_rule_ids', 'ruleIds must be an array of strings', 'ruleIds')
      }
      await store.setSessionRules(session, input.ruleIds as string[])
      return store.getState(session)
    }
    case 'save-session-preset': {
      const session = requireSession(getSession, input.sessionId)
      await store.saveSessionAsPreset(
        session,
        input.name as string,
        input.description as string | null | undefined,
      )
      return store.getState(session)
    }
    case 'create-rule': {
      await store.createRule({
        title: input.title as string,
        category: input.category as string | null | undefined,
        body: input.body as string,
      })
      return store.getState()
    }
    case 'update-rule': {
      const id = requireActionId(input.id)
      await store.updateRule(id, {
        title: input.title as string,
        category: input.category as string | null | undefined,
        body: input.body as string,
      })
      return store.getState()
    }
    case 'delete-rule': {
      await store.deleteRule(requireActionId(input.id))
      return store.getState()
    }
    case 'create-preset': {
      if (!Array.isArray(input.ruleIds)) {
        throw new RuleSwitcherError('invalid_rule_ids', 'ruleIds must be an array of strings', 'ruleIds')
      }
      await store.createPreset({
        name: input.name as string,
        description: input.description as string | null | undefined,
        ruleIds: input.ruleIds as string[],
      })
      return store.getState()
    }
    case 'update-preset': {
      const id = requireActionId(input.id)
      if (!Array.isArray(input.ruleIds)) {
        throw new RuleSwitcherError('invalid_rule_ids', 'ruleIds must be an array of strings', 'ruleIds')
      }
      await store.updatePreset(id, {
        name: input.name as string,
        description: input.description as string | null | undefined,
        ruleIds: input.ruleIds as string[],
      })
      return store.getState()
    }
    case 'delete-preset': {
      await store.deletePreset(requireActionId(input.id))
      return store.getState()
    }
    case 'set-default': {
      const presetId = input.presetId
      if (presetId !== null && typeof presetId !== 'string') {
        throw new RuleSwitcherError('invalid_request', 'presetId must be a string or null', 'presetId')
      }
      await store.setDefault(presetId)
      return store.getState()
    }
    case 'restore-builtins': {
      await store.restoreBuiltins()
      return store.getState()
    }
    default:
      throw new RuleSwitcherError('invalid_action', `Unknown action: ${input.action}`, 'action')
  }
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let settled = false
    let tooLarge = false
    let size = 0
    const chunks: Buffer[] = []
    const settle = (fn: () => void): void => {
      if (settled) return
      settled = true
      fn()
    }
    req.on('data', (chunk: Buffer | string) => {
      if (settled || tooLarge) return
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))
      size += buffer.length
      if (size > MAX_BODY_BYTES) {
        tooLarge = true
        chunks.length = 0
        return
      }
      chunks.push(buffer)
    })
    req.on('end', () => {
      settle(() => {
        if (tooLarge) {
          reject(new RuleSwitcherError('too_large', 'The request body is too large'))
          return
        }
        const text = Buffer.concat(chunks).toString('utf8')
        if (text.trim().length === 0) {
          reject(new RuleSwitcherError('invalid_request', 'The request body is empty'))
          return
        }
        try {
          resolve(JSON.parse(text))
        } catch {
          reject(new RuleSwitcherError('invalid_request', 'The request body is not valid JSON'))
        }
      })
    })
    req.on('aborted', () => settle(() => reject(new RuleSwitcherError('invalid_request', 'The request was aborted'))))
    req.on('error', () => settle(() => reject(new RuleSwitcherError('invalid_request', 'The request body could not be read'))))
  })
}

function sendJson(res: ServerResponse, status: number, body: StateResponse): void {
  if (res.writableEnded || res.headersSent) return
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

function sendError(res: ServerResponse, status: number, code: string, field?: string, value?: string): void {
  const error = { code, ...(field === undefined ? {} : { field }), ...(value === undefined ? {} : { value }) }
  sendJson(res, status, { ok: false, error })
}

function statusForError(error: RuleSwitcherError): number {
  switch (error.code) {
    case 'forbidden':
      return 403
    case 'rule_not_found':
    case 'preset_not_found':
    case 'session_not_found':
      return 404
    case 'duplicate_rule_title':
    case 'duplicate_preset_name':
    case 'builtin_conflict':
      return 409
    case 'too_large':
      return 413
    case 'write_failed':
    case 'internal_error':
      return 500
    default:
      return 400
  }
}

function logWarning(logger: RouteLogger | undefined, message: string): void {
  try {
    logger?.warn?.(message)
  } catch {
    // Logging must never change the response.
  }
}

/** Create the authenticated owner-only state and action HTTP handlers. */
export function createWebHandlers(options: WebHandlerOptions): WebHandlers {
  const { store, getSession, logger } = options

  const state: WebHandlers['state'] = async (req, res, peer) => {
    if (!isOwnerPeer(peer)) {
      sendError(res, 403, 'forbidden')
      return
    }
    if (req.method !== 'GET') {
      sendError(res, 405, 'method_not_allowed')
      return
    }
    try {
      req.resume?.()
      const url = new URL(req.url ?? '/', 'http://localhost')
      const sessionId = url.searchParams.get('sessionId')
      let result: PublicState
      if (sessionId === null || sessionId.length === 0) {
        result = store.getState()
      } else {
        const session = requireSession(getSession, sessionId)
        result = store.getState(session)
      }
      sendJson(res, 200, { ok: true, state: result })
    } catch (error) {
      if (error instanceof RuleSwitcherError) {
        sendError(res, statusForError(error), error.code, error.field, error.value)
        return
      }
      logWarning(logger, `[rule-switcher] state request failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
      sendError(res, 500, 'internal_error')
    }
  }

  const action: WebHandlers['action'] = async (req, res, peer) => {
    if (!isOwnerPeer(peer)) {
      sendError(res, 403, 'forbidden')
      return
    }
    if (req.method !== 'POST') {
      sendError(res, 405, 'method_not_allowed')
      return
    }
    try {
      const body = await readJsonBody(req)
      const result = await dispatchAction(store, body, getSession)
      sendJson(res, 200, { ok: true, state: result })
    } catch (error) {
      if (error instanceof RuleSwitcherError) {
        sendError(res, statusForError(error), error.code, error.field, error.value)
        return
      }
      logWarning(logger, `[rule-switcher] action failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
      sendError(res, 500, 'write_failed')
    }
  }

  return { state, action }
}
