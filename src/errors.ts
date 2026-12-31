export class RuleSwitcherError extends Error {
  readonly code: string
  readonly field?: string
  readonly value?: string

  constructor(code: string, message?: string, field?: string, value?: string) {
    super(message ?? code)
    this.name = 'RuleSwitcherError'
    this.code = code
    this.field = field
    this.value = value
  }
}
