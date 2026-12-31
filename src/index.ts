import { renderActiveRules } from './render'
import { createWebHandlers, sessionInfoOf, type SessionLike } from './routes'
import { RuleStore, ruleSwitcherDomain, type RuleSwitcherDomain, type StoreLogger } from './store'

interface LoggerLike extends StoreLogger {
  info?(message: string): void
  error?(message: string): void
}

interface PromptSectionContext {
  session?: SessionLike
}

interface SystemPromptService {
  section(section: {
    name: string
    order: number
    interpolate?: boolean
    replacement?: string
    retirement?: string
    text: (context: PromptSectionContext) => string
  }): () => void
  getSectionOrder(name: string): number
}

interface StorageDomainService {
  open(spec: unknown): Promise<unknown>
}

interface SessionsService {
  get(id: string): SessionLike | undefined
}

interface WebRoute {
  kind: 'exact' | 'prefix'
  path: string
  handler: (req: unknown, res: unknown, peer?: unknown) => void | Promise<void>
}

interface WebServerService {
  register(route: WebRoute): () => void
}

interface ScopedContext {
  webServer: WebServerService
  effect(fn: () => unknown, label?: string): void
}

interface PluginContext {
  systemPrompt: SystemPromptService
  storageDomain: StorageDomainService
  sessions: SessionsService
  logger?: LoggerLike
  effect(fn: () => unknown, label?: string): void
  inject(services: readonly string[], callback: (ctx: ScopedContext) => void): void
}

export const name = 'rule-switcher'
export const inject = ['systemPrompt', 'storageDomain', 'sessions']

const PROMPT_SECTION_NAME = 'rule-switcher:active'
const PROMPT_SECTION_ORDER_OFFSET = 100
const PROMPT_REPLACEMENT =
  'The session work rules changed. The earlier session work rules no longer apply. Use only the rules in the latest update; if the latest update contains no rules, no extra session work rules are active.'

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Activate the rule library, prompt section, and HTTP bridge for the Web UI. */
export async function apply(ctx: PluginContext): Promise<void> {
  const domain = await ctx.storageDomain.open(ruleSwitcherDomain) as RuleSwitcherDomain
  const store = new RuleStore(domain, { logger: ctx.logger })
  try {
    await store.initialize()
  } catch (error) {
    try {
      await domain.close()
    } catch (closeError) {
      ctx.logger?.warn?.(`[rule-switcher] closing the domain after an initialization failure failed: ${errorText(closeError)}`)
    }
    throw error
  }

  ctx.effect(() => async () => {
    store.dispose()
    await store.flush()
    await domain.close()
  }, 'rule-switcher: storage')

  ctx.effect(() => {
    const order = ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_SUFFIX') + PROMPT_SECTION_ORDER_OFFSET
    return ctx.systemPrompt.section({
      name: PROMPT_SECTION_NAME,
      order,
      interpolate: false,
      replacement: PROMPT_REPLACEMENT,
      text: (context) => {
        try {
          const session = sessionInfoOf(context.session)
          if (session === undefined) return ''
          return renderActiveRules(store.getActiveRules(session))
        } catch (error) {
          try {
            ctx.logger?.warn?.(`[rule-switcher] prompt rendering failed: ${errorText(error)}`)
          } catch {
            // Prompt assembly must keep working even when logging fails.
          }
          return ''
        }
      },
    })
  }, 'rule-switcher: prompt section')

  const handlers = createWebHandlers({
    store,
    getSession: (sessionId) => ctx.sessions.get(sessionId),
    logger: ctx.logger,
  })

  ctx.inject(['webServer'], (scoped) => {
    scoped.effect(
      () => scoped.webServer.register({
        kind: 'exact',
        path: '/api/rule-switcher/state',
        handler: handlers.state as WebRoute['handler'],
      }),
      'rule-switcher: state route',
    )
    scoped.effect(
      () => scoped.webServer.register({
        kind: 'exact',
        path: '/api/rule-switcher/action',
        handler: handlers.action as WebRoute['handler'],
      }),
      'rule-switcher: action route',
    )
  })
}
