import { z } from 'zod'
import { javascriptSourceLimit } from '../javascript-limits.ts'

export const codingSnapshotLimit = 1800

type Data = null | boolean | number | string | Data[] | { [key: string]: Data }

const data: z.ZodType<Data> = z.lazy(() =>
  z.union([
    z.null(),
    z.boolean(),
    z.number(),
    z.string().max(512),
    z.array(data).max(32),
    z
      .record(z.string().max(80), data)
      .refine((value) => Object.keys(value).length <= 32),
  ]),
)
const id = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/)
const title = z.string().min(1).max(120)
const prose = z.string().min(1).max(1400)
const code = z.string().min(1).max(javascriptSourceLimit)
export const exceptionNames = [
  'Error',
  'TypeError',
  'RangeError',
  'ReferenceError',
  'SyntaxError',
  'URIError',
  'EvalError',
  'AggregateError',
] as const

const expected = z.discriminatedUnion('compare', [
  z.strictObject({ compare: z.literal('equal'), value: data }),
  z.strictObject({
    compare: z.literal('approximate'),
    value: z.number(),
    tolerance: z.number().positive(),
  }),
  z.strictObject({ compare: z.literal('undefined') }),
  z.strictObject({
    compare: z.literal('throws'),
    name: z.enum(exceptionNames),
  }),
])
const slot = z.strictObject({
  slot: id,
  path: z
    .array(z.union([z.string().min(1).max(80), z.int().min(0).max(31)]))
    .max(6)
    .optional(),
})
const step = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('call'),
    target: z.union([z.literal('entry'), slot]),
    args: z.array(z.union([slot, z.strictObject({ value: data })])).max(8),
    save: id.optional(),
    expected: expected.optional(),
  }),
  z.strictObject({
    kind: z.literal('inspect'),
    target: slot,
    expected,
  }),
])
const testCase = z.strictObject({
  id,
  title,
  category: z.enum(['normal', 'boundary', 'pitfall']),
  inputs: z.record(id, data).optional(),
  steps: z.array(step).min(1).max(24),
})

const identifier = z.string().regex(/^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/)
const fixture = z.strictObject({
  kind: z.literal('throwing-function'),
  slot: id,
  property: identifier,
})

export const codingTestPlanSchema = z
  .discriminatedUnion('schemaVersion', [
    z.strictObject({
      schemaVersion: z.literal(1),
      entry: identifier,
      tests: z.array(testCase).min(1).max(16),
    }),
    z.strictObject({
      schemaVersion: z.literal(2),
      entry: identifier,
      tests: z
        .array(
          testCase.extend({
            fixtures: z.array(fixture).min(1).max(8).optional(),
          }),
        )
        .min(1)
        .max(16),
    }),
  ])
  .superRefine((plan, ctx) => {
    const ids = new Set<string>()
    function issue(path: (string | number)[], message: string) {
      ctx.addIssue({ code: 'custom', path, message })
    }

    let size = 0
    function count(value: Data, depth: number): boolean {
      if (depth > 8 || ++size > 2500) return false
      if (typeof value === 'string') size += value.length
      if (value !== null && typeof value === 'object') {
        return Object.entries(value).every(([key, item]) => {
          size += key.length
          return count(item, depth + 1)
        })
      }
      return size <= 2500
    }

    plan.tests.forEach((test, testIndex) => {
      const path = ['tests', testIndex]
      if (ids.has(test.id)) issue(path, '测试 ID 必须唯一。')
      ids.add(test.id)
      const slots = new Set(Object.keys(test.inputs ?? {}))
      const values = Object.values(test.inputs ?? {})
      const fixtureProperties = new Set<string>()
      const propertyCounts = new Map<string, number>()
      const fixtures =
        plan.schemaVersion === 2 ? (plan.tests[testIndex]?.fixtures ?? []) : []
      fixtures.forEach((fixture, index) => {
        const location = [...path, 'fixtures', index]
        const target = test.inputs?.[fixture.slot]
        values.push(fixture)
        if (
          !target ||
          typeof target !== 'object' ||
          Array.isArray(target) ||
          !slots.has(fixture.slot)
        ) {
          issue(location, '函数夹具必须引用已有的 JSON 对象输入。')
          return
        }
        const key = `${fixture.slot}.${fixture.property}`
        if (
          Object.hasOwn(target, fixture.property) ||
          fixtureProperties.has(key)
        )
          issue(location, '函数夹具不能覆盖已有属性。')
        fixtureProperties.add(key)
        const count =
          (propertyCounts.get(fixture.slot) ?? Object.keys(target).length) + 1
        propertyCounts.set(fixture.slot, count)
        if (count > 32) issue(location, '输入对象超出属性数量上限。')
      })
      if (!test.steps.some((step) => step.expected))
        issue(path, '用例至少需要一次断言。')
      test.steps.forEach((step, index) => {
        const location = [...path, 'steps', index]
        if (step.target !== 'entry' && !slots.has(step.target.slot))
          issue(location, '目标必须引用已有绑定。')
        if (step.expected?.compare === 'equal') {
          values.push(step.expected.value)
          if (JSON.stringify(step.expected.value).length > codingSnapshotLimit)
            issue(location, '预期结果超出反馈大小上限。')
        }
        if (step.kind === 'inspect' && step.expected.compare === 'throws')
          issue(location, '异常断言只适用于调用。')
        if (step.kind !== 'call') return
        for (const arg of step.args) {
          if ('value' in arg) values.push(arg.value)
          else if (!slots.has(arg.slot))
            issue(location, '参数必须引用已有绑定。')
        }
        if (step.save) {
          if (slots.has(step.save) || step.expected?.compare === 'throws')
            issue(location, '保存标识必须唯一，且该调用应正常返回。')
          slots.add(step.save)
        }
        if (!step.save && !step.expected)
          issue(location, '调用须保存返回值或声明断言。')
      })
      if (!values.every((value) => count(value, 0)))
        issue(path, '测试数据超出深度或总大小上限。')
    })
  })

export const codingChallengeSchema = z.strictObject({
  id,
  title,
  module: title,
  mode: z.enum(['complete', 'repair', 'implement']),
  objective: prose,
  task: prose,
  starter: code,
  plan: codingTestPlanSchema,
  hints: z.array(prose).min(1).max(5),
  solution: z.strictObject({ source: code, explanation: prose }),
  verification: prose,
})

export type CodingChallenge = z.infer<typeof codingChallengeSchema>
export type CodingTestPlan = z.infer<typeof codingTestPlanSchema>
export type CodingExpected = z.infer<typeof expected>
export type CodingData = Data
