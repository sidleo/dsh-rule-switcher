import test from 'node:test'
import assert from 'node:assert/strict'
import { ApiError } from '../src/client/api'
import { DICTIONARIES, formatTemplate, lookup, type Lang } from '../src/client/i18n'
import { errorText } from '../src/client/state'

function translator(lang: Lang) {
  return (key: string, vars?: Record<string, string | number>): string => {
    const template = lookup(lang, key) ?? key
    return formatTemplate(template, vars)
  }
}

test('unknown error codes fall back to the localized generic message', () => {
  assert.equal(errorText(translator('en'), new ApiError('not_a_real_code', 500)), DICTIONARIES.en.error_generic)
  assert.equal(errorText(translator('zh'), new ApiError('not_a_real_code', 500)), DICTIONARIES.zh.error_generic)
})

test('built-in restore conflicts name the custom rule or preset', () => {
  const en = translator('en')
  const zh = translator('zh')
  const ruleError = new ApiError('builtin_conflict', 409, 'title', '写作风格与受众')
  assert.equal(
    errorText(en, ruleError),
    'A custom rule named “写作风格与受众” uses a built-in title. Rename that custom rule first.',
  )
  assert.match(errorText(zh, ruleError), /内置规则名称「写作风格与受众」已被自定义规则占用/)
  const presetError = new ApiError('builtin_conflict', 409, 'name', '我的组合')
  assert.match(errorText(en, presetError), /custom preset named “我的组合”/)
  assert.match(errorText(zh, presetError), /内置组合名称「我的组合」已被自定义组合占用/)
})
