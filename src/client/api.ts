import type { Action, PublicState } from '../protocol'

const API = '/api/rule-switcher'

export class ApiError extends Error {
  readonly code: string
  readonly status: number
  readonly field?: string
  readonly value?: string

  constructor(code: string, status: number, field?: string, value?: string) {
    super(code)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.field = field
    this.value = value
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  return new ApiError('network_error', 0)
}

async function parseState(res: Response): Promise<PublicState> {
  let payload: unknown
  try {
    payload = await res.json()
  } catch {
    if (res.status === 401 || res.status === 403) throw new ApiError('forbidden', res.status)
    throw new ApiError(res.ok ? 'invalid_response' : 'http_error', res.status)
  }
  if (typeof payload === 'object' && payload !== null && (payload as { ok?: unknown }).ok === true) {
    const state = (payload as { state?: PublicState }).state
    if (state !== undefined) return state
  }
  const info = (payload as { error?: { code?: unknown; field?: unknown; value?: unknown } } | null)?.error
  if (info !== undefined && typeof info.code === 'string') {
    throw new ApiError(
      info.code,
      res.status,
      typeof info.field === 'string' ? info.field : undefined,
      typeof info.value === 'string' ? info.value : undefined,
    )
  }
  if (res.status === 401 || res.status === 403) throw new ApiError('forbidden', res.status)
  throw new ApiError(res.ok ? 'invalid_response' : 'http_error', res.status)
}

export async function fetchState(sessionId?: string): Promise<PublicState> {
  const query = sessionId === undefined || sessionId.length === 0
    ? ''
    : `?sessionId=${encodeURIComponent(sessionId)}`
  let res: Response
  try {
    res = await fetch(`${API}/state${query}`, {
      method: 'GET',
      headers: { accept: 'application/json' },
      credentials: 'same-origin',
    })
  } catch {
    throw new ApiError('network_error', 0)
  }
  return parseState(res)
}

export async function postAction(action: Action): Promise<PublicState> {
  let res: Response
  try {
    res = await fetch(`${API}/action`, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
      },
      credentials: 'same-origin',
      body: JSON.stringify(action),
    })
  } catch {
    throw new ApiError('network_error', 0)
  }
  return parseState(res)
}
