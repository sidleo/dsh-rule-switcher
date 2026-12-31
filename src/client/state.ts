import React from 'react'
import type { Action, PublicState } from '../protocol'
import { ApiError, fetchState, postAction, toApiError } from './api'
import { formatTemplate, lookup, type Lang, type Translate } from './i18n'

let dataRevision = 0
const dataListeners = new Set<() => void>()

export function notifyDataChanged(): void {
  dataRevision += 1
  for (const listener of [...dataListeners]) listener()
}

function subscribeData(listener: () => void): () => void {
  dataListeners.add(listener)
  return () => {
    dataListeners.delete(listener)
  }
}

function dataSnapshot(): number {
  return dataRevision
}

export function currentLanguage(ctx: any): Lang {
  try {
    const active = ctx?.locale?.getLocale?.()?.active
    return typeof active === 'string' && active.toLowerCase().startsWith('zh') ? 'zh' : 'en'
  } catch {
    return 'en'
  }
}

export function translateNow(ctx: any, key: string, vars?: Record<string, string | number>): string {
  const template = lookup(currentLanguage(ctx), key) ?? key
  return formatTemplate(template, vars)
}

export function useT(ctx: any): Translate {
  const subscribe = React.useCallback((listener: () => void) => ctx.locale.subscribe(listener), [ctx])
  const snapshot = React.useCallback(() => ctx.locale.getSnapshot().revision, [ctx])
  React.useSyncExternalStore(subscribe, snapshot, snapshot)
  const lang = currentLanguage(ctx)
  return React.useCallback((key: string, vars?: Record<string, string | number>) => {
    const template = lookup(lang, key) ?? key
    return formatTemplate(template, vars)
  }, [lang])
}

export function errorText(t: Translate, error: ApiError | null): string {
  if (error === null) return ''
  if (error.code === 'builtin_conflict' && error.value !== undefined) {
    return t(error.field === 'title' ? 'error_builtin_conflict_rule' : 'error_builtin_conflict_preset', { name: error.value })
  }
  const key = `error_${error.code}`
  const message = t(key)
  return message === key ? t('error_generic') : message
}

export interface RemoteState {
  state: PublicState | null
  error: ApiError | null
  loading: boolean
  refresh: () => Promise<void>
  applyState: (next: PublicState) => void
}

export function useRemoteState(ctx: any, sessionId?: string): RemoteState {
  const [state, setState] = React.useState<PublicState | null>(null)
  const [error, setError] = React.useState<ApiError | null>(null)
  const [loading, setLoading] = React.useState(true)
  const revision = React.useSyncExternalStore(subscribeData, dataSnapshot, dataSnapshot)
  const requestId = React.useRef(0)

  React.useEffect(() => {
    setState(null)
    setError(null)
    setLoading(true)
    requestId.current += 1
  }, [sessionId])

  const load = React.useCallback(async (): Promise<void> => {
    const id = ++requestId.current
    try {
      const next = await fetchState(sessionId)
      if (id !== requestId.current) return
      setState(next)
      setError(null)
      setLoading(false)
    } catch (err) {
      if (id !== requestId.current) return
      setError(toApiError(err))
      setLoading(false)
    }
  }, [sessionId])

  React.useEffect(() => {
    void load()
  }, [load, revision])

  const applyState = React.useCallback((next: PublicState) => {
    requestId.current += 1
    setState(next)
    setError(null)
    setLoading(false)
  }, [])

  return { state, error, loading, refresh: load, applyState }
}

/** Run one action and return its error instead of throwing, so forms can show it inline. */
export async function sendAction(action: Action): Promise<{ state: PublicState; error: null } | { state: null; error: ApiError }> {
  try {
    return { state: await postAction(action), error: null }
  } catch (err) {
    return { state: null, error: toApiError(err) }
  }
}
