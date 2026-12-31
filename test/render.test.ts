import test from 'node:test'
import assert from 'node:assert/strict'
import { BUILTIN_PRESETS, BUILTIN_RULES } from '../src/builtins'
import { renderActiveRules } from '../src/render'

test('empty rule set renders nothing', () => {
  assert.equal(renderActiveRules([]), '')
})

test('active rules render in order with stable framing', () => {
  const text = renderActiveRules([
    { title: '发散探索', body: '先扩展方向。' },
    { title: '独立判断', body: '按事实判断。' },
  ])
  assert.match(text, /^## Session work rules\n/)
  assert.match(text, /Apply only the latest version\./)
  const first = text.indexOf('### 发散探索')
  const second = text.indexOf('### 独立判断')
  assert.ok(first > 0)
  assert.ok(second > first)
  assert.match(text, /先扩展方向。/)
  assert.match(text, /按事实判断。/)
})

test('rule text is rendered literally, including template braces', () => {
  const text = renderActiveRules([{ title: '字面量', body: '保留 {{cwd}} 和 {{name}}。' }])
  assert.match(text, /\{\{cwd\}\}/)
  assert.match(text, /\{\{name\}\}/)
})

test('built-in seed is internally consistent', () => {
  assert.equal(BUILTIN_RULES.length, 9)
  assert.equal(BUILTIN_PRESETS.length, 5)
  const ids = new Set(BUILTIN_RULES.map((rule) => rule.id))
  assert.equal(ids.size, BUILTIN_RULES.length)
  for (const preset of BUILTIN_PRESETS) {
    for (const ruleId of preset.ruleIds) assert.ok(ids.has(ruleId), `${preset.id} references ${ruleId}`)
  }
})
