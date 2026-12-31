import React from 'react'
import { SettingsPage } from './Settings'
import { Switcher, type PortalComponent } from './Switcher'
import { translateNow } from './state'

interface ClientSlotRegistration {
  name: string
  id: string
  order?: number
  label?: string | (() => string)
}

interface ClientContext {
  slots: {
    inject(key: string, callback: () => (() => void) | undefined): () => void
    register(options: ClientSlotRegistration, component: React.ComponentType<any>): () => void
  }
  locale: any
}

interface SwitcherSlotProps {
  sessionId?: unknown
  useDocumentPortal?: unknown
}

export const inject = ['slots', 'locale']

/** Register the composer chip and the Settings page. */
export function apply(ctx: ClientContext): void {
  const SwitcherSlot = (props: SwitcherSlotProps): React.ReactElement | null => {
    if (typeof props.sessionId !== 'string') return null
    if (typeof props.useDocumentPortal !== 'function') return null
    return (
      <Switcher
        ctx={ctx}
        sessionId={props.sessionId}
        useDocumentPortal={props.useDocumentPortal as () => PortalComponent}
      />
    )
  }

  const SettingsSlot = (): React.ReactElement => <SettingsPage ctx={ctx} />

  ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
    name: 'conversation.input.left',
    id: 'rule-switcher',
    order: 10,
    label: () => translateNow(ctx, 'nav'),
  }, SwitcherSlot))

  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'rule-switcher',
    order: 66,
    label: () => translateNow(ctx, 'nav'),
  }, SettingsSlot))
}
