import { z } from 'zod'
import type { ConfiguredLab } from '../../shared/teaching/configured-lab.ts'

const forms = ['expression', 'block-return', 'block-no-return'] as const
const label = z.string().trim().min(1).max(100)
export const arrowReturnLab = z
  .strictObject({
    title: label,
    prompt: z.string().trim().min(1).max(300),
    input: z.strictObject({
      min: z.number().int().min(-20).max(-1),
      max: z.number().int().min(1).max(20),
      initial: z.number().int(),
    }),
    cases: z
      .array(z.strictObject({ form: z.enum(forms), label }))
      .length(forms.length),
  })
  .refine(
    ({ input, cases }) =>
      input.initial >= input.min &&
      input.initial <= input.max &&
      input.initial !== 0 &&
      new Set(cases.map(({ form }) => form)).size === forms.length &&
      new Set(cases.map(({ label }) => label)).size === forms.length,
    { message: '初值须为范围内的非零整数，三个方案的形式与标签须各不相同。' },
  )

function scenario({
  form,
  label,
}: z.infer<
  typeof arrowReturnLab
>['cases'][number]): ConfiguredLab['scenarios'][number] {
  const concise = form === 'expression'
  const returns = form !== 'block-no-return'
  const code = concise
    ? ['const double = (n) => n * 2']
    : ['const double = (n) => {', returns ? '  return n * 2' : '  n * 2', '}']
  const callLine = code.length + 2
  code.push(
    'function observe(n) {',
    '  const result = double(n)',
    '  console.log(result)',
    '}',
  )
  return {
    id: form,
    label,
    code,
    steps: [
      {
        line: callLine,
        label: '调用 double，将控件选定的实参交给形参 n。',
        actions: [
          { op: 'assign', to: 'parameter', from: { kind: 'input', id: 'n' } },
        ],
      },
      {
        line: concise ? 1 : 2,
        label: '求出 n * 2。观察乘积与调用结果在何时出现。',
        actions: [
          {
            op: 'arithmetic',
            operator: 'multiply',
            to: 'product',
            left: { kind: 'node', id: 'parameter' },
            right: { kind: 'value', value: 2 },
          },
        ],
      },
      {
        line: callLine,
        label: concise
          ? '表达式的值作为返回值，调用得到乘积。'
          : returns
            ? 'return 把乘积交给调用者。'
            : '函数体到达末尾，调用得到 undefined。',
        actions: [
          {
            op: 'assign',
            to: 'result',
            from: returns
              ? { kind: 'node', id: 'product' }
              : { kind: 'value', value: null },
          },
        ],
      },
      {
        line: callLine + 1,
        label: '打印调用结果。',
        actions: [{ op: 'log', value: { kind: 'node', id: 'result' } }],
      },
    ],
  }
}

export function materializeArrowReturnLab({
  title,
  prompt,
  input,
  cases,
}: z.infer<typeof arrowReturnLab>) {
  const config: ConfiguredLab = {
    graph: {
      layout: 'relations',
      nodes: [
        { id: 'parameter', label: '形参 n', kind: 'parameter' },
        { id: 'product', label: '乘积 n × 2', kind: 'variable' },
        { id: 'result', label: '调用结果', kind: 'result' },
      ],
      edges: [
        { from: 'parameter', to: 'product', label: '乘以 2' },
        { from: 'product', to: 'result', label: '返回乘积时传递' },
      ],
    },
    inputs: [
      {
        type: 'integer',
        id: 'n',
        label: '实参 n',
        allowMissing: false,
        ...input,
      },
    ],
    scenarios: cases.map(scenario),
  }
  return {
    observations: [
      {
        stage: 'experiment' as const,
        block: {
          type: 'configured-lab',
          runner: 'state-steps',
          title,
          prompt: prompt + ' 控件把选定的整数传给 observe。',
          config,
        },
      },
    ],
    capabilityGaps: [],
  }
}
