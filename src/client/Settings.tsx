import React from 'react'
import type { Action, PublicPreset, PublicRule } from '../protocol'
import { ApiError } from './api'
import { errorText, notifyDataChanged, sendAction, useRemoteState, useT } from './state'
import { SETTINGS_CSS } from './styles'
import { CheckIcon } from './icons'
import type { Translate } from './i18n'

export interface SettingsProps {
  ctx: any
}

type RunAction = (action: Action) => Promise<ApiError | null>

interface RuleDraft {
  title: string
  category: string
  body: string
}

interface PresetDraft {
  name: string
  description: string
  ruleIds: string[]
}

interface RuleGroup {
  category: string
  rules: PublicRule[]
}

function groupRules(rules: PublicRule[]): RuleGroup[] {
  const groups = new Map<string, PublicRule[]>()
  for (const rule of rules) {
    const group = groups.get(rule.category)
    if (group === undefined) groups.set(rule.category, [rule])
    else group.push(rule)
  }
  return [...groups.entries()].map(([category, group]) => ({ category, rules: group }))
}

function uniqueCopyName(base: string, suffix: string, existing: string[], maxLength: number): string {
  const taken = new Set(existing.map((value) => value.toLowerCase()))
  const stem = (base + suffix).slice(0, maxLength).trim()
  let candidate = stem
  let index = 2
  while (taken.has(candidate.toLowerCase())) {
    const tail = ` ${index}`
    candidate = (stem.slice(0, Math.max(0, maxLength - tail.length)) + tail).trim()
    index += 1
  }
  return candidate
}

function cancelOnEscape(event: React.KeyboardEvent, disabled: boolean, cancel: () => void): void {
  if (event.key !== 'Escape') return
  if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
  event.preventDefault()
  event.stopPropagation()
  if (!disabled) cancel()
}

function RuleForm({
  t,
  pending,
  initial,
  onSubmit,
  onCancel,
}: {
  t: Translate
  pending: boolean
  initial?: RuleDraft
  onSubmit: (draft: RuleDraft) => Promise<ApiError | null>
  onCancel: () => void
}): React.ReactElement {
  const [title, setTitle] = React.useState(initial?.title ?? '')
  const [category, setCategory] = React.useState(initial?.category ?? '')
  const [body, setBody] = React.useState(initial?.body ?? '')
  const [error, setError] = React.useState<ApiError | null>(null)
  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    setError(null)
    const next = await onSubmit({
      title: title.trim(),
      category: category.trim() || t('categoryPlaceholder'),
      body,
    })
    if (next !== null) setError(next)
  }
  return (
    <form className="rsw-form" onSubmit={(event) => { void submit(event) }} onKeyDownCapture={(event) => cancelOnEscape(event, pending, onCancel)}>
      <label className="rsw-field">
        <span className="rsw-fieldLabel">{t('ruleTitle')}</span>
        <input className="rsw-input" autoFocus value={title} maxLength={60} disabled={pending} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <label className="rsw-field">
        <span className="rsw-fieldLabel">{t('ruleCategory')}</span>
        <input className="rsw-input" value={category} maxLength={20} placeholder={t('categoryPlaceholder')} disabled={pending} onChange={(event) => setCategory(event.target.value)} />
      </label>
      <label className="rsw-field">
        <span className="rsw-fieldLabel">{t('ruleBody')} · {t('charCount', { count: body.length })}</span>
        <textarea className="rsw-textarea" rows={8} value={body} maxLength={16000} disabled={pending} onChange={(event) => setBody(event.target.value)} />
      </label>
      {error !== null && <div className="rsw-error" role="alert">{errorText(t, error)}</div>}
      <div className="rsw-formActions">
        <button type="button" className="rsw-btn" disabled={pending} onClick={onCancel}>{t('cancel')}</button>
        <button type="submit" className="rsw-btn rsw-btnPrimary" disabled={pending}>{pending ? t('saving') : t('save')}</button>
      </div>
    </form>
  )
}

function PresetForm({
  t,
  pending,
  rules,
  initial,
  onSubmit,
  onCancel,
}: {
  t: Translate
  pending: boolean
  rules: PublicRule[]
  initial?: PresetDraft
  onSubmit: (draft: PresetDraft) => Promise<ApiError | null>
  onCancel: () => void
}): React.ReactElement {
  const [name, setName] = React.useState(initial?.name ?? '')
  const [description, setDescription] = React.useState(initial?.description ?? '')
  const [selected, setSelected] = React.useState<Set<string>>(() => new Set(initial?.ruleIds ?? []))
  const [error, setError] = React.useState<ApiError | null>(null)
  const groups = groupRules(rules)
  const toggle = (ruleId: string, checked: boolean): void => {
    setSelected((current) => {
      const next = new Set(current)
      if (checked) next.add(ruleId)
      else next.delete(ruleId)
      return next
    })
  }
  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    setError(null)
    const ruleIds = rules.map((rule) => rule.id).filter((id) => selected.has(id))
    const next = await onSubmit({ name: name.trim(), description, ruleIds })
    if (next !== null) setError(next)
  }
  return (
    <form className="rsw-form" onSubmit={(event) => { void submit(event) }} onKeyDownCapture={(event) => cancelOnEscape(event, pending, onCancel)}>
      <label className="rsw-field">
        <span className="rsw-fieldLabel">{t('name')}</span>
        <input className="rsw-input" autoFocus value={name} maxLength={60} disabled={pending} onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="rsw-field">
        <span className="rsw-fieldLabel">{t('description')}</span>
        <textarea className="rsw-textarea" rows={2} value={description} maxLength={300} placeholder={t('presetDescriptionPlaceholder')} disabled={pending} onChange={(event) => setDescription(event.target.value)} />
      </label>
      <div className="rsw-field">
        <span className="rsw-fieldLabel">{t('presetRules')}</span>
        {rules.length === 0 ? (
          <div className="rsw-empty">{t('noRuleChoices')}</div>
        ) : (
          <div className="rsw-ruleChecks">
            {groups.map((group) => (
              <div key={group.category} className="rsw-choiceGroup">
                <div className="rsw-choiceGroupLabel">{group.category}</div>
                {group.rules.map((rule) => (
                  <label key={rule.id} className="rsw-ruleChoice">
                    <span className="rsw-checkControl">
                      <input
                        className="rsw-check"
                        type="checkbox"
                        checked={selected.has(rule.id)}
                        disabled={pending}
                        onChange={(event) => toggle(rule.id, event.target.checked)}
                      />
                      <span className="rsw-checkGlyph" aria-hidden="true"><CheckIcon size={12} /></span>
                    </span>
                    <span className="rsw-ruleChoiceTitle">{rule.title}</span>
                  </label>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      {error !== null && <div className="rsw-error" role="alert">{errorText(t, error)}</div>}
      <div className="rsw-formActions">
        <button type="button" className="rsw-btn" disabled={pending} onClick={onCancel}>{t('cancel')}</button>
        <button type="submit" className="rsw-btn rsw-btnPrimary" disabled={pending}>{pending ? t('saving') : t('save')}</button>
      </div>
    </form>
  )
}

function RuleCard({
  rule,
  allRules,
  t,
  pending,
  run,
  onDeleted,
}: {
  rule: PublicRule
  allRules: PublicRule[]
  t: Translate
  pending: boolean
  run: RunAction
  onDeleted: () => void
}): React.ReactElement {
  const [editing, setEditing] = React.useState(false)
  const [confirming, setConfirming] = React.useState(false)
  const [error, setError] = React.useState<ApiError | null>(null)
  const [restoreEditFocus, setRestoreEditFocus] = React.useState(false)
  const editButtonRef = React.useRef<HTMLButtonElement | null>(null)
  const deleteButtonRef = React.useRef<HTMLButtonElement | null>(null)
  const cancelDeleteRef = React.useRef<HTMLButtonElement | null>(null)
  const confirmId = React.useId()
  React.useEffect(() => {
    if (!editing && restoreEditFocus) {
      editButtonRef.current?.focus()
      setRestoreEditFocus(false)
    }
  }, [editing, restoreEditFocus])
  React.useEffect(() => {
    if (confirming) cancelDeleteRef.current?.focus()
  }, [confirming])
  const startEdit = (): void => { setError(null); setConfirming(false); setEditing(true) }
  const cancelEdit = (): void => { setRestoreEditFocus(true); setEditing(false) }
  const cancelConfirm = (): void => { setConfirming(false); deleteButtonRef.current?.focus() }

  if (editing) {
    return (
      <div className="rsw-card">
        <RuleForm
          t={t}
          pending={pending}
          initial={{ title: rule.title, category: rule.category, body: rule.body }}
          onCancel={cancelEdit}
          onSubmit={async (draft) => {
            setError(null)
            const next = await run({ action: 'update-rule', id: rule.id, title: draft.title, category: draft.category, body: draft.body })
            if (next === null) {
              setRestoreEditFocus(true)
              setEditing(false)
            }
            return next
          }}
        />
      </div>
    )
  }

  const duplicate = async (): Promise<void> => {
    setError(null)
    const title = uniqueCopyName(rule.title, t('duplicateSuffix'), allRules.map((item) => item.title), 60)
    const next = await run({ action: 'create-rule', title, category: rule.category, body: rule.body })
    if (next !== null) setError(next)
  }

  const remove = async (): Promise<void> => {
    setError(null)
    const next = await run({ action: 'delete-rule', id: rule.id })
    if (next !== null) setError(next)
    else onDeleted()
  }

  return (
    <div className="rsw-card">
      <div className="rsw-cardHead">
        <div className="rsw-cardTitleRow">
          <h3 className="rsw-cardTitle">{rule.title}</h3>
          {rule.builtin && <span className="rsw-badge">{t('builtin')}</span>}
        </div>
        <div className="rsw-actions">
          <button ref={editButtonRef} type="button" className="rsw-btn rsw-btnSmall" disabled={pending} aria-label={`${t('edit')} ${rule.title}`} onClick={startEdit}>{t('edit')}</button>
          <button type="button" className="rsw-btn rsw-btnSmall" disabled={pending} aria-label={`${t('duplicateAction')} ${rule.title}`} onClick={() => { void duplicate() }}>{t('duplicateAction')}</button>
          <button ref={deleteButtonRef} type="button" className="rsw-btn rsw-btnSmall rsw-btnDanger" disabled={pending} aria-label={`${t('delete')} ${rule.title}`} aria-expanded={confirming} aria-controls={confirming ? confirmId : undefined} onClick={() => { setError(null); setConfirming(true) }}>{t('delete')}</button>
        </div>
      </div>
      <p className="rsw-cardText rsw-rulePreview">{rule.body}</p>
      {error !== null && <div className="rsw-error" role="alert">{errorText(t, error)}</div>}
      {confirming && (
        <div id={confirmId} className="rsw-inlineConfirm" onKeyDownCapture={(event) => cancelOnEscape(event, pending, cancelConfirm)}>
          <div className="rsw-inlineConfirmText">{t('deleteRuleQuestion')} {t('deleteRuleHint')}</div>
          <div className="rsw-actions">
            <button ref={cancelDeleteRef} type="button" className="rsw-btn rsw-btnSmall" disabled={pending} onClick={cancelConfirm}>{t('cancel')}</button>
            <button type="button" className="rsw-btn rsw-btnSmall rsw-btnDanger" disabled={pending} onClick={() => { void remove() }}>{t('confirmDelete')}</button>
          </div>
        </div>
      )}
    </div>
  )
}

function PresetCard({
  preset,
  allPresets,
  rules,
  t,
  pending,
  run,
  isDefault,
  onDeleted,
}: {
  preset: PublicPreset
  allPresets: PublicPreset[]
  rules: PublicRule[]
  t: Translate
  pending: boolean
  run: RunAction
  isDefault: boolean
  onDeleted: () => void
}): React.ReactElement {
  const [editing, setEditing] = React.useState(false)
  const [confirming, setConfirming] = React.useState(false)
  const [error, setError] = React.useState<ApiError | null>(null)
  const [restoreEditFocus, setRestoreEditFocus] = React.useState(false)
  const editButtonRef = React.useRef<HTMLButtonElement | null>(null)
  const deleteButtonRef = React.useRef<HTMLButtonElement | null>(null)
  const cancelDeleteRef = React.useRef<HTMLButtonElement | null>(null)
  const confirmId = React.useId()
  const ruleTitles = preset.ruleIds
    .map((id) => rules.find((rule) => rule.id === id)?.title)
    .filter((title): title is string => title !== undefined)
  React.useEffect(() => {
    if (!editing && restoreEditFocus) {
      editButtonRef.current?.focus()
      setRestoreEditFocus(false)
    }
  }, [editing, restoreEditFocus])
  React.useEffect(() => {
    if (confirming) cancelDeleteRef.current?.focus()
  }, [confirming])
  const startEdit = (): void => { setError(null); setConfirming(false); setEditing(true) }
  const cancelEdit = (): void => { setRestoreEditFocus(true); setEditing(false) }
  const cancelConfirm = (): void => { setConfirming(false); deleteButtonRef.current?.focus() }

  if (editing) {
    return (
      <div className="rsw-card">
        <PresetForm
          t={t}
          pending={pending}
          rules={rules}
          initial={{ name: preset.name, description: preset.description, ruleIds: preset.ruleIds }}
          onCancel={cancelEdit}
          onSubmit={async (draft) => {
            setError(null)
            const next = await run({ action: 'update-preset', id: preset.id, name: draft.name, description: draft.description, ruleIds: draft.ruleIds })
            if (next === null) {
              setRestoreEditFocus(true)
              setEditing(false)
            }
            return next
          }}
        />
      </div>
    )
  }

  const duplicate = async (): Promise<void> => {
    setError(null)
    const name = uniqueCopyName(preset.name, t('duplicateSuffix'), allPresets.map((item) => item.name), 60)
    const next = await run({ action: 'create-preset', name, description: preset.description, ruleIds: preset.ruleIds })
    if (next !== null) setError(next)
  }

  const remove = async (): Promise<void> => {
    setError(null)
    const next = await run({ action: 'delete-preset', id: preset.id })
    if (next !== null) setError(next)
    else onDeleted()
  }

  return (
    <div className="rsw-card">
      <div className="rsw-cardHead">
        <div className="rsw-cardTitleRow">
          <h3 className="rsw-cardTitle">{preset.name}</h3>
          {preset.builtin && <span className="rsw-badge">{t('builtin')}</span>}
        </div>
        <div className="rsw-actions">
          <button ref={editButtonRef} type="button" className="rsw-btn rsw-btnSmall" disabled={pending} aria-label={`${t('edit')} ${preset.name}`} onClick={startEdit}>{t('edit')}</button>
          <button type="button" className="rsw-btn rsw-btnSmall" disabled={pending} aria-label={`${t('duplicateAction')} ${preset.name}`} onClick={() => { void duplicate() }}>{t('duplicateAction')}</button>
          <button ref={deleteButtonRef} type="button" className="rsw-btn rsw-btnSmall rsw-btnDanger" disabled={pending} aria-label={`${t('delete')} ${preset.name}`} aria-expanded={confirming} aria-controls={confirming ? confirmId : undefined} onClick={() => { setError(null); setConfirming(true) }}>{t('delete')}</button>
        </div>
      </div>
      {preset.description.length > 0 && <p className="rsw-cardText">{preset.description}</p>}
      <p className="rsw-hint">
        {t('ruleCountInPreset', { count: ruleTitles.length })}
        {ruleTitles.length > 0 ? ` · ${ruleTitles.join(t('listSeparator'))}` : ''}
      </p>
      {error !== null && <div className="rsw-error" role="alert">{errorText(t, error)}</div>}
      {confirming && (
        <div id={confirmId} className="rsw-inlineConfirm" onKeyDownCapture={(event) => cancelOnEscape(event, pending, cancelConfirm)}>
          <div className="rsw-inlineConfirmText">
            {t('deletePresetQuestion')} {t('deletePresetHint')}
            {isDefault ? ` ${t('deletePresetDefaultHint')}` : ''}
          </div>
          <div className="rsw-actions">
            <button ref={cancelDeleteRef} type="button" className="rsw-btn rsw-btnSmall" disabled={pending} onClick={cancelConfirm}>{t('cancel')}</button>
            <button type="button" className="rsw-btn rsw-btnSmall rsw-btnDanger" disabled={pending} onClick={() => { void remove() }}>{t('confirmDelete')}</button>
          </div>
        </div>
      )}
    </div>
  )
}

function LoadingSkeleton({ t }: { t: Translate }): React.ReactElement {
  return (
    <div className="rsw-skeletonList" aria-busy="true" aria-label={t('loading')}>
      <div className="rsw-skeleton rsw-skeletonLine" />
      <div className="rsw-skeleton rsw-skeletonLine" />
      <div className="rsw-skeleton rsw-skeletonLine" />
    </div>
  )
}

export function SettingsPage({ ctx }: SettingsProps): React.ReactElement {
  const t = useT(ctx)
  const { state, error, loading, refresh, applyState } = useRemoteState(ctx)
  const [tab, setTab] = React.useState<'presets' | 'rules'>('presets')
  const [pending, setPending] = React.useState(false)
  const pendingRef = React.useRef(false)
  const [pageError, setPageError] = React.useState<ApiError | null>(null)
  const [creatingRule, setCreatingRule] = React.useState(false)
  const [creatingPreset, setCreatingPreset] = React.useState(false)
  const [restoreConfirm, setRestoreConfirm] = React.useState(false)
  const [restoreError, setRestoreError] = React.useState<ApiError | null>(null)
  const [restoreReturnFocus, setRestoreReturnFocus] = React.useState(false)
  const headingRef = React.useRef<HTMLHeadingElement | null>(null)
  const sectionRef = React.useRef<HTMLElement | null>(null)
  const newRuleRef = React.useRef<HTMLButtonElement | null>(null)
  const newPresetRef = React.useRef<HTMLButtonElement | null>(null)
  const restoreButtonRef = React.useRef<HTMLButtonElement | null>(null)
  const returnFocusRef = React.useRef<'rule' | 'preset' | null>(null)

  React.useEffect(() => {
    const onFocus = (): void => { void refresh() }
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') void refresh()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [refresh])

  React.useEffect(() => {
    if (!creatingRule && returnFocusRef.current === 'rule') {
      returnFocusRef.current = null
      newRuleRef.current?.focus()
    }
  }, [creatingRule])

  React.useEffect(() => {
    if (!creatingPreset && returnFocusRef.current === 'preset') {
      returnFocusRef.current = null
      newPresetRef.current?.focus()
    }
  }, [creatingPreset])

  React.useEffect(() => {
    if (!restoreConfirm && restoreReturnFocus) {
      setRestoreReturnFocus(false)
      restoreButtonRef.current?.focus()
    }
  }, [restoreConfirm, restoreReturnFocus])

  const focusHeading = React.useCallback((): void => {
    requestAnimationFrame(() => { headingRef.current?.focus() })
  }, [])

  const guardEscape = (event: React.KeyboardEvent<HTMLElement>): void => {
    if (event.key !== 'Escape') return
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
    if (event.defaultPrevented) return
    const root = sectionRef.current
    if (root === null || root.querySelector('.rsw-form, .rsw-inlineConfirm') === null) return
    event.preventDefault()
    event.stopPropagation()
  }

  const cancelRestore = (): void => {
    setRestoreConfirm(false)
    setRestoreError(null)
    setRestoreReturnFocus(true)
  }

  const run = React.useCallback(async (action: Action): Promise<ApiError | null> => {
    if (pendingRef.current) return new ApiError('busy', 0)
    pendingRef.current = true
    setPending(true)
    setPageError(null)
    const result = await sendAction(action)
    pendingRef.current = false
    setPending(false)
    if (result.error !== null) return result.error
    applyState(result.state)
    notifyDataChanged()
    return null
  }, [applyState])

  const groups = state === null ? [] : groupRules(state.rules)

  return (
    <section ref={sectionRef} className="rsw-scope rsw-settings" aria-busy={pending} onKeyDown={guardEscape}>
      <style>{SETTINGS_CSS}</style>
      <div className="rsw-head">
        <h2 ref={headingRef} tabIndex={-1} className="rsw-title">{t('nav')}</h2>
        <p className="rsw-intro">{t('intro')}</p>
        <p className="rsw-note">{t('builtinSnapshotHint')}</p>
      </div>
      {pageError !== null && <div className="rsw-error" role="alert">{errorText(t, pageError)}</div>}
      {state === null ? (
        loading ? (
          <LoadingSkeleton t={t} />
        ) : (
          <div className="rsw-loadError">
            <div className="rsw-label">{t('loadFailed')}</div>
            <div className="rsw-hint">{errorText(t, error)}</div>
            <button type="button" className="rsw-btn rsw-btnSmall" onClick={() => { void refresh() }}>{t('retry')}</button>
          </div>
        )
      ) : (
        <>
          {error !== null && (
            <div className="rsw-banner" role="alert">
              <span>{t('refreshFailed')}</span>
              <button type="button" className="rsw-btn rsw-btnSmall" onClick={() => { void refresh() }}>{t('retry')}</button>
            </div>
          )}
          <div className="rsw-defaultRow">
            <div className="rsw-defaultText">
              <div className="rsw-label">{t('defaultLabel')}</div>
              <div className="rsw-hint">{t('defaultHint')}</div>
            </div>
            <select
              className="rsw-select"
              value={state.defaultPresetId ?? ''}
              disabled={pending}
              aria-label={t('defaultLabel')}
              onChange={(event) => { void (async () => {
                const value = event.target.value
                const next = await run({ action: 'set-default', presetId: value === '' ? null : value })
                if (next !== null) setPageError(next)
              })() }}
            >
              <option value="">{t('none')}</option>
              {state.presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
            </select>
          </div>
          <div className="rsw-tabs">
            <button type="button" className="rsw-tab" aria-pressed={tab === 'presets'} onClick={() => setTab('presets')}>
              {t('sectionPresets')}<span className="rsw-tabCount">{state.presets.length}</span>
            </button>
            <button type="button" className="rsw-tab" aria-pressed={tab === 'rules'} onClick={() => setTab('rules')}>
              {t('sectionRules')}<span className="rsw-tabCount">{state.rules.length}</span>
            </button>
          </div>
          <div className="rsw-pane" hidden={tab !== 'presets'}>
              <div className="rsw-listHead">
                <span className="rsw-label">{t('sectionPresets')}</span>
                <button ref={newPresetRef} type="button" className="rsw-btn rsw-btnSmall" disabled={pending || creatingPreset} onClick={() => { returnFocusRef.current = null; setCreatingPreset(true); setPageError(null) }}>{t('newPreset')}</button>
              </div>
              {creatingPreset && (
                <div className="rsw-card">
                  <PresetForm
                    t={t}
                    pending={pending}
                    rules={state.rules}
                    onCancel={() => { returnFocusRef.current = 'preset'; setCreatingPreset(false) }}
                    onSubmit={async (draft) => {
                      const next = await run({ action: 'create-preset', name: draft.name, description: draft.description, ruleIds: draft.ruleIds })
                      if (next === null) {
                        returnFocusRef.current = 'preset'
                        setCreatingPreset(false)
                      }
                      return next
                    }}
                  />
                </div>
              )}
              {state.presets.length === 0 && !creatingPreset ? (
                <div className="rsw-emptyState">
                  <div className="rsw-emptyTitle">{t('noPresets')}</div>
                  <div className="rsw-emptyText">{t('noPresetsHint')}</div>
                </div>
              ) : (
                <div className="rsw-list">
                  {state.presets.map((preset) => (
                    <PresetCard key={preset.id} preset={preset} allPresets={state.presets} rules={state.rules} t={t} pending={pending} run={run} isDefault={state.defaultPresetId === preset.id} onDeleted={focusHeading} />
                  ))}
                </div>
              )}
            </div>
          <div className="rsw-pane" hidden={tab !== 'rules'}>
              <div className="rsw-listHead">
                <span className="rsw-label">{t('sectionRules')}</span>
                <button ref={newRuleRef} type="button" className="rsw-btn rsw-btnSmall" disabled={pending || creatingRule} onClick={() => { returnFocusRef.current = null; setCreatingRule(true); setPageError(null) }}>{t('newRule')}</button>
              </div>
              {creatingRule && (
                <div className="rsw-card">
                  <RuleForm
                    t={t}
                    pending={pending}
                    onCancel={() => { returnFocusRef.current = 'rule'; setCreatingRule(false) }}
                    onSubmit={async (draft) => {
                      const next = await run({ action: 'create-rule', title: draft.title, category: draft.category, body: draft.body })
                      if (next === null) {
                        returnFocusRef.current = 'rule'
                        setCreatingRule(false)
                      }
                      return next
                    }}
                  />
                </div>
              )}
              {state.rules.length === 0 && !creatingRule ? (
                <div className="rsw-emptyState">
                  <div className="rsw-emptyTitle">{t('noRules')}</div>
                  <div className="rsw-emptyText">{t('noRulesHint')}</div>
                </div>
              ) : (
                <div className="rsw-list">
                  {groups.map((group) => (
                    <div key={group.category} className="rsw-group">
                      <div className="rsw-listGroupTitle">{group.category}</div>
                      {group.rules.map((rule) => (
                        <RuleCard key={rule.id} rule={rule} allRules={state.rules} t={t} pending={pending} run={run} onDeleted={focusHeading} />
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          <div className="rsw-restore">
            {restoreConfirm ? (
              <div className="rsw-inlineConfirm" onKeyDownCapture={(event) => cancelOnEscape(event, pending, cancelRestore)}>
                <div className="rsw-inlineConfirmText">{t('restoreQuestion')} {t('restoreHint')}</div>
                <div className="rsw-actions">
                  <button type="button" className="rsw-btn rsw-btnSmall" autoFocus disabled={pending} onClick={cancelRestore}>{t('cancel')}</button>
                  <button type="button" className="rsw-btn rsw-btnSmall rsw-btnDanger" disabled={pending} onClick={() => { void (async () => {
                    setRestoreError(null)
                    const next = await run({ action: 'restore-builtins' })
                    if (next === null) {
                      setRestoreError(null)
                      setRestoreReturnFocus(true)
                      setRestoreConfirm(false)
                    } else {
                      setRestoreError(next)
                    }
                  })() }}>{t('confirmRestore')}</button>
                </div>
                {restoreError !== null && <div className="rsw-error" role="alert">{errorText(t, restoreError)}</div>}
              </div>
            ) : (
              <button ref={restoreButtonRef} type="button" className="rsw-btn rsw-btnSmall" disabled={pending} onClick={() => { setRestoreConfirm(true); setRestoreError(null); setPageError(null) }}>{t('restoreBuiltins')}</button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
