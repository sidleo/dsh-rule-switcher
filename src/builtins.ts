export interface BuiltinRule {
  id: string
  title: string
  category: string
  body: string
  order: number
}

export interface BuiltinPreset {
  id: string
  name: string
  description: string
  ruleIds: string[]
  order: number
}

export const BUILTIN_RULES: readonly BuiltinRule[] = [
  {
    id: 'builtin-diverge',
    title: '发散探索',
    category: '思考',
    order: 10,
    body: '面对开放问题，先给出至少三种机制不同的可选方向，说明各自的适用条件、代价和主要风险。暂缓收敛到单一答案，除非用户明确要求作出选择。',
  },
  {
    id: 'builtin-follow',
    title: '严格照做',
    category: '执行',
    order: 20,
    body: '按用户指定的目标、范围和做法执行。把未经要求的新方向、重构和额外产出放到交付之后再提。必须偏离指定做法时，先说明原因并征得确认。',
  },
  {
    id: 'builtin-clarify',
    title: '先问清楚',
    category: '思考',
    order: 30,
    body: '开始前检查目标、范围和验收标准。存在会改变做法或结果的缺口时，一次问完关键问题，并给出默认假设。信息足够时直接继续。',
  },
  {
    id: 'builtin-execute',
    title: '直接推进',
    category: '执行',
    order: 40,
    body: '需求已明确或改动可逆时直接执行，用最小可行步骤推进。在进度说明中写出采用的假设和取舍，不替低风险决定停下来请示。',
  },
  {
    id: 'builtin-incremental',
    title: '小步验证',
    category: '执行',
    order: 50,
    body: '把工作拆成可验证的小步。每一步先定完成条件，执行后检查结果再进入下一步。出现偏差先修正，不把问题带到后续步骤。',
  },
  {
    id: 'builtin-verify',
    title: '严格自检',
    category: '执行',
    order: 60,
    body: '交付前逐项对照请求和限制条件检查结果，实际运行可执行的验证，并如实报告通过范围、未验证项和剩余风险。',
  },
  {
    id: 'builtin-judge',
    title: '独立判断',
    category: '思考',
    order: 70,
    body: '依据事实评估用户的前提和方案。发现明显问题或有更简单做法时直接指出并给出理由。没有新证据时不附和。',
  },
  {
    id: 'builtin-answer-first',
    title: '结论先行',
    category: '表达',
    order: 80,
    body: '先给结论或结果，再给支撑信息。只保留读者做决定或行动所需的内容。',
  },
  {
    id: 'builtin-explain',
    title: '讲解清楚',
    category: '表达',
    order: 90,
    body: '先用大白话讲清是什么和为什么，再给专业细节。给出依据、例子和验证方式，让读者能据此判断或操作。',
  },
]

export const BUILTIN_PRESETS: readonly BuiltinPreset[] = [
  {
    id: 'builtin-explore',
    name: '发散思考',
    description: '先扩展方向，再给判断与建议。',
    order: 10,
    ruleIds: ['builtin-diverge', 'builtin-judge'],
  },
  {
    id: 'builtin-follow',
    name: '照做执行',
    description: '严格按指定范围执行，交付前完成自检。',
    order: 20,
    ruleIds: ['builtin-follow', 'builtin-verify'],
  },
  {
    id: 'builtin-execute',
    name: '快速交付',
    description: '直接推进，小步验证，交付前自检。',
    order: 30,
    ruleIds: ['builtin-execute', 'builtin-incremental', 'builtin-verify'],
  },
  {
    id: 'builtin-clarify',
    name: '先问后做',
    description: '先澄清关键缺口，再开始执行。',
    order: 40,
    ruleIds: ['builtin-clarify', 'builtin-judge'],
  },
  {
    id: 'builtin-explain',
    name: '讲解模式',
    description: '先讲清结论和原因，再给细节。',
    order: 50,
    ruleIds: ['builtin-answer-first', 'builtin-explain'],
  },
]
