export interface RenderableRule {
  title: string
  body: string
}

/** Render every active rule as one stable, self-contained system-prompt section. */
export function renderActiveRules(rules: readonly RenderableRule[]): string {
  if (rules.length === 0) return ''
  const lines = [
    '## Session work rules',
    'The user selected these working-style rules for this session. Apply them together with the other instructions. They may change between model steps. Apply only the latest version.',
  ]
  for (const rule of rules) {
    lines.push('', `### ${rule.title}`, rule.body)
  }
  return lines.join('\n')
}
