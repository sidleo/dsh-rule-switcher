import React from 'react'
import type { Action, PublicRule } from '../protocol'
import { errorText, notifyDataChanged, sendAction, useRemoteState, useT } from './state'
import { SWITCHER_CSS } from './styles'
import { CheckIcon, PlusIcon } from './icons'
import type { ApiError } from './api'

// The hide delay lets the pointer cross the gap from a rule row into its preview card.
const PREVIEW_DELAY_MS = 350
const PREVIEW_HIDE_DELAY_MS = 200

export type PortalComponent = React.ComponentType<{ children?: React.ReactNode }>

export interface SwitcherProps {
  ctx: any
  sessionId: string
  useDocumentPortal: () => PortalComponent
}

interface PanelPosition {
  left: number
  width: number
  top?: number
  bottom?: number
  maxHeight: number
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

function computePosition(trigger: HTMLElement): PanelPosition {
  const rect = trigger.getBoundingClientRect()
  const margin = 12
  const gap = 4
  const viewportWidth = window.innerWidth
  const viewportHeight = window.innerHeight
  const width = Math.max(0, Math.min(336, viewportWidth - margin * 2))
  const left = Math.max(margin, Math.min(rect.left, viewportWidth - width - margin))
  const spaceAbove = rect.top - gap - margin
  const spaceBelow = viewportHeight - rect.bottom - gap - margin
  const above = spaceAbove >= spaceBelow
  const available = Math.max(80, above ? spaceAbove : spaceBelow)
  const maxHeight = Math.min(420, available)
  return above
    ? { left, width, bottom: viewportHeight - rect.top + gap, maxHeight }
    : { left, width, top: rect.bottom + gap, maxHeight }
}

function Chevron() {
  return (
    <svg className="rsw-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function Switcher({ ctx, sessionId, useDocumentPortal }: SwitcherProps) {
  const t = useT(ctx)
  const { state, error, loading, refresh, applyState } = useRemoteState(ctx, sessionId)
  const Portal = useDocumentPortal()
  const triggerRef = React.useRef<HTMLButtonElement | null>(null)
  const panelRef = React.useRef<HTMLDivElement | null>(null)
  const saveButtonRef = React.useRef<HTMLButtonElement | null>(null)
  const pendingRef = React.useRef(false)
  const panelId = React.useId()
  const [open, setOpen] = React.useState(false)
  const [position, setPosition] = React.useState<PanelPosition | null>(null)
  const [pending, setPending] = React.useState(false)
  const [actionError, setActionError] = React.useState<ApiError | null>(null)
  const [saveOpen, setSaveOpen] = React.useState(false)
  const [saveName, setSaveName] = React.useState('')
  const [restoreSaveFocus, setRestoreSaveFocus] = React.useState(false)
  const [hoverPreviewId, setHoverPreviewId] = React.useState<string | null>(null)
  const [focusPreviewId, setFocusPreviewId] = React.useState<string | null>(null)
  const previewShowTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const previewHideTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const previewCardRef = React.useRef<HTMLDivElement | null>(null)
  const previewId = `${panelId}-preview`
  const previewAnchorName = `--rsw-preview-${panelId.replace(/[^\w-]/g, '')}`

  React.useEffect(() => {
    setOpen(false)
    setSaveOpen(false)
    setSaveName('')
    setActionError(null)
    setRestoreSaveFocus(false)
  }, [sessionId])

  React.useEffect(() => {
    if (previewShowTimer.current !== null) {
      clearTimeout(previewShowTimer.current)
      previewShowTimer.current = null
    }
    if (previewHideTimer.current !== null) {
      clearTimeout(previewHideTimer.current)
      previewHideTimer.current = null
    }
    setHoverPreviewId(null)
    setFocusPreviewId(null)
  }, [open, sessionId])

  React.useEffect(() => () => {
    if (previewShowTimer.current !== null) clearTimeout(previewShowTimer.current)
    if (previewHideTimer.current !== null) clearTimeout(previewHideTimer.current)
  }, [])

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

  const updatePosition = React.useCallback((): void => {
    const trigger = triggerRef.current
    if (trigger === null) return
    setPosition(computePosition(trigger))
  }, [])

  React.useLayoutEffect(() => {
    if (!open) return
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, updatePosition])

  React.useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => { panelRef.current?.focus() })
    return () => cancelAnimationFrame(frame)
  }, [open])

  React.useEffect(() => {
    if (!open) {
      setRestoreSaveFocus(false)
      return
    }
    if (!saveOpen && restoreSaveFocus) {
      saveButtonRef.current?.focus()
      setRestoreSaveFocus(false)
    }
  }, [open, saveOpen, restoreSaveFocus])

  React.useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node | null
      if (target === null) return
      if (panelRef.current?.contains(target) === true) return
      if (triggerRef.current?.contains(target) === true) return
      if (previewCardRef.current?.contains(target) === true) return
      setOpen(false)
      setSaveOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [open])

  React.useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.isComposing || event.keyCode === 229) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        if (pendingRef.current) return
        if (saveOpen) {
          setSaveOpen(false)
          setSaveName('')
          setRestoreSaveFocus(true)
          return
        }
        setOpen(false)
        setSaveOpen(false)
        triggerRef.current?.focus()
        return
      }
      if (event.key !== 'Tab') return
      const panel = panelRef.current
      if (panel === null) return
      const active = document.activeElement
      if (!(active instanceof HTMLElement) || !panel.contains(active)) return
      const items = Array.from(panel.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]',
      )).filter((element) => element.closest('[hidden]') === null)
      if (items.length === 0) {
        event.preventDefault()
        panel.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey) {
        if (active === first || active === panel) {
          event.preventDefault()
          last.focus()
        }
      } else if (active === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [open, saveOpen])

  const apply = React.useCallback(async (action: Action): Promise<boolean> => {
    if (pendingRef.current) return false
    pendingRef.current = true
    setPending(true)
    setActionError(null)
    const result = await sendAction(action)
    pendingRef.current = false
    setPending(false)
    if (result.error !== null) {
      setActionError(result.error)
      return false
    }
    applyState(result.state)
    notifyDataChanged()
    return true
  }, [applyState])

  const openPanel = (): void => {
    setActionError(null)
    setSaveOpen(false)
    setSaveName('')
    setRestoreSaveFocus(false)
    const trigger = triggerRef.current
    if (trigger !== null) setPosition(computePosition(trigger))
    setOpen(true)
    void refresh()
  }

  const cancelSave = (): void => {
    setRestoreSaveFocus(true)
    setSaveOpen(false)
    setSaveName('')
  }

  const activeIds = state?.session?.ruleIds ?? []
  const activeSet = new Set(activeIds)
  const currentPreset = state?.session?.presetId
  const activePreset = currentPreset === null || currentPreset === undefined || state === null
    ? undefined
    : state.presets.find((preset) => preset.id === currentPreset)
  const allActive = state !== null && state.rules.length > 0 && activeIds.length === state.rules.length
  const stateLabel = activePreset !== undefined
    ? activePreset.name
    : allActive
      ? t('allRulesOption')
      : activeIds.length > 0
        ? t('ruleCount', { count: activeIds.length })
        : t('navShort')
  const groups = state === null ? [] : groupRules(state.rules)

  const previewRuleId = hoverPreviewId ?? focusPreviewId
  const previewRule = previewRuleId !== null && state !== null
    ? state.rules.find((rule) => rule.id === previewRuleId)
    : undefined

  const cancelPreviewHide = (): void => {
    if (previewHideTimer.current === null) return
    clearTimeout(previewHideTimer.current)
    previewHideTimer.current = null
  }

  const showPreviewOnHover = (ruleId: string): void => {
    cancelPreviewHide()
    if (previewShowTimer.current !== null) {
      clearTimeout(previewShowTimer.current)
      previewShowTimer.current = null
    }
    if (hoverPreviewId !== null) {
      setHoverPreviewId(ruleId)
      return
    }
    previewShowTimer.current = setTimeout(() => {
      previewShowTimer.current = null
      setHoverPreviewId(ruleId)
    }, PREVIEW_DELAY_MS)
  }

  const schedulePreviewHide = (): void => {
    if (previewShowTimer.current !== null) {
      clearTimeout(previewShowTimer.current)
      previewShowTimer.current = null
    }
    cancelPreviewHide()
    previewHideTimer.current = setTimeout(() => {
      previewHideTimer.current = null
      setHoverPreviewId(null)
    }, PREVIEW_HIDE_DELAY_MS)
  }

  const clearPreviewHover = (): void => {
    if (previewShowTimer.current !== null) {
      clearTimeout(previewShowTimer.current)
      previewShowTimer.current = null
    }
    cancelPreviewHide()
    setHoverPreviewId(null)
  }

  if (error?.code === 'forbidden') return null

  const toggleRule = async (ruleId: string, checked: boolean): Promise<void> => {
    if (state === null) return
    const next = new Set(state.session?.ruleIds ?? [])
    if (checked) next.add(ruleId)
    else next.delete(ruleId)
    const ruleIds = state.rules.map((rule) => rule.id).filter((id) => next.has(id))
    await apply({ action: 'set-session-rules', sessionId, ruleIds })
  }

  const savePreset = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (saveName.trim().length === 0) return
    const ok = await apply({ action: 'save-session-preset', sessionId, name: saveName.trim() })
    if (ok) {
      setRestoreSaveFocus(true)
      setSaveOpen(false)
      setSaveName('')
    }
  }

  return (
    <>
      <style>{SWITCHER_CSS}</style>
      <button
        ref={triggerRef}
        type="button"
        className="rsw-chip"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={t('buttonAria', { state: stateLabel })}
        title={stateLabel}
        onClick={() => { if (open) setOpen(false); else openPanel() }}
      >
        <span className="rsw-chipFull">{stateLabel}</span>
        <span className="rsw-chipShort">{t('navShort')}</span>
        <Chevron />
      </button>
      {open && position !== null && (
        <Portal>
          <div
            ref={panelRef}
            id={panelId}
            className="rsw-scope rsw-panel"
            role="dialog"
            aria-label={t('nav')}
            aria-busy={pending}
            tabIndex={-1}
            style={{
              left: position.left,
              width: position.width,
              top: position.top,
              bottom: position.bottom,
              maxHeight: position.maxHeight,
            }}
          >
            <div className="rsw-panelMaterial" aria-hidden="true" />
            {actionError !== null && <div className="rsw-error" role="alert">{errorText(t, actionError)}</div>}
            <div className="rsw-panelBody" onScroll={clearPreviewHover}>
              {state === null ? (
                loading ? (
                  <div className="rsw-empty">{t('loading')}</div>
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
                  <section aria-labelledby={`${panelId}-presets`}>
                    <div id={`${panelId}-presets`} className="rsw-sectionHead">{t('sectionPresets')}</div>
                    <button
                      type="button"
                      className="rsw-preset"
                      aria-pressed={state.session !== undefined && activeIds.length === 0}
                      disabled={pending || state.session === undefined}
                        onClick={() => { void apply({ action: 'apply-preset-to-session', sessionId, presetId: null }) }}
                      >
                      <span className="rsw-presetName">{t('noRulesOption')}</span>
                      <span className="rsw-presetCheck" aria-hidden="true"><CheckIcon /></span>
                    </button>
                    <button
                      type="button"
                      className="rsw-preset"
                      aria-pressed={allActive}
                      disabled={pending || state.session === undefined || state.rules.length === 0}
                      title={t('allRulesOption')}
                      onClick={() => { void apply({ action: 'set-session-rules', sessionId, ruleIds: state.rules.map((rule) => rule.id) }) }}
                    >
                      <span className="rsw-presetName">{t('allRulesOption')}</span>
                      <span className="rsw-presetCount">{t('ruleCountShort', { count: state.rules.length })}</span>
                      <span className="rsw-presetCheck" aria-hidden="true"><CheckIcon /></span>
                    </button>
                    {state.presets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        className="rsw-preset"
                        aria-pressed={currentPreset === preset.id}
                        disabled={pending || state.session === undefined}
                        title={preset.name}
                        onClick={() => { void apply({ action: 'apply-preset-to-session', sessionId, presetId: preset.id }) }}
                      >
                        <span className="rsw-presetName">{preset.name}</span>
                        <span className="rsw-presetCount">{t('ruleCountShort', { count: preset.ruleIds.length })}</span>
                        <span className="rsw-presetCheck" aria-hidden="true"><CheckIcon /></span>
                      </button>
                    ))}
                  </section>
                  <div className="rsw-separator" aria-hidden="true" />
                  <section aria-labelledby={`${panelId}-rules`}>
                    <div id={`${panelId}-rules`} className="rsw-sectionHead">{t('sectionRules')}</div>
                    {state.rules.length === 0 ? (
                      <div className="rsw-empty">{t('noRules')} {t('noRulesManageHint')}</div>
                    ) : groups.map((group) => (
                      <div key={group.category} className="rsw-group">
                        <div className="rsw-groupTitle">{group.category}</div>
                        {group.rules.map((rule) => (
                          <label
                            key={rule.id}
                            className="rsw-ruleRow"
                            style={previewRuleId === rule.id ? ({ anchorName: previewAnchorName } as React.CSSProperties) : undefined}
                            onPointerEnter={(event) => {
                              if (event.pointerType === 'touch') return
                              showPreviewOnHover(rule.id)
                            }}
                            onPointerLeave={schedulePreviewHide}
                            onFocus={(event) => {
                              if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) {
                                setFocusPreviewId(rule.id)
                              }
                            }}
                            onBlur={(event) => {
                              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
                              setFocusPreviewId((current) => (current === rule.id ? null : current))
                            }}
                          >
                            <span className="rsw-checkControl">
                              <input
                                className="rsw-check"
                                type="checkbox"
                                checked={activeSet.has(rule.id)}
                                disabled={pending || state.session === undefined}
                                aria-describedby={previewRuleId === rule.id ? previewId : undefined}
                                onChange={(event) => { void toggleRule(rule.id, event.target.checked) }}
                              />
                              <span className="rsw-checkGlyph" aria-hidden="true"><CheckIcon size={12} /></span>
                            </span>
                            <span className="rsw-ruleRowTitle">{rule.title}</span>
                          </label>
                        ))}
                      </div>
                    ))}
                  </section>
                </>
              )}
            </div>
            {state !== null && state.session !== undefined && (
              <div className="rsw-panelFoot">
                <div className="rsw-panelHint">{t('nextStep')}</div>
                {saveOpen ? (
                  <form className="rsw-saveForm" onSubmit={(event) => { void savePreset(event) }}>
                    <input
                      className="rsw-menuInput"
                      autoFocus
                      value={saveName}
                      maxLength={60}
                      placeholder={t('presetNamePlaceholder')}
                      aria-label={t('presetNamePlaceholder')}
                      disabled={pending}
                      onChange={(event) => setSaveName(event.target.value)}
                    />
                    <div className="rsw-saveActions">
                      <button type="button" className="rsw-btn rsw-btnSmall rsw-btnGhost" disabled={pending} onClick={cancelSave}>{t('cancel')}</button>
                      <button type="submit" className="rsw-btn rsw-btnSmall rsw-btnPrimary" disabled={pending || saveName.trim().length === 0}>{pending ? t('saving') : t('save')}</button>
                    </div>
                  </form>
                ) : (
                  <button
                    ref={saveButtonRef}
                    type="button"
                    className="rsw-menuAction"
                    disabled={pending || activeIds.length === 0}
                    onClick={() => { setSaveOpen(true); setActionError(null); setRestoreSaveFocus(false) }}
                  >
                    <span className="rsw-menuActionIcon" aria-hidden="true"><PlusIcon /></span>
                    <span>{t('saveAsPreset')}</span>
                  </button>
                )}
              </div>
            )}
          </div>
          {previewRule !== undefined && (
            <div
              ref={previewCardRef}
              id={previewId}
              className="rsw-preview"
              role="tooltip"
              style={{ positionAnchor: previewAnchorName } as React.CSSProperties}
              onPointerEnter={cancelPreviewHide}
              onPointerLeave={schedulePreviewHide}
            >
              <div className="rsw-previewTitle">{previewRule.title}</div>
              <div className="rsw-previewBody">{previewRule.body}</div>
            </div>
          )}
        </Portal>
      )}
    </>
  )
}
