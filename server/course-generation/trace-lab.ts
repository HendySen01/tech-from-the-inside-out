import { z } from 'zod'
import type { ConfiguredLab } from '../../shared/teaching/configured-lab.ts'

const label = z.string().trim().min(1).max(120)
export const traceLab = z
  .strictObject({
    title: label,
    prompt: z.string().trim().min(1).max(300),
    stateLabel: label,
    scenarios: z
      .array(
        z
          .strictObject({
            label,
            code: z.array(z.string().min(1).max(240)).min(1).max(32),
            steps: z
              .array(
                z.strictObject({
                  line: z.number().int().min(1).max(32),
                  label: z.string().trim().min(1).max(240),
                  state: label,
                  output: z
                    .union([
                      label,
                      z.number().int().min(-1000).max(1000),
                      z.boolean(),
                      z.strictObject({ kind: z.literal('undefined') }),
                    ])
                    .nullable(),
                }),
              )
              .min(2)
              .max(12),
          })
          .superRefine(({ code, steps }, ctx) => {
            steps.forEach(({ line }, index) => {
              if (line > code.length)
                ctx.addIssue({
                  code: 'custom',
                  path: ['steps', index, 'line'],
                  message: '步骤引用了不存在的源码行。',
                })
            })
          }),
      )
      .min(2)
      .max(4),
  })
  .refine(
    ({ scenarios }) =>
      new Set(scenarios.map(({ label }) => label)).size === scenarios.length,
    { path: ['scenarios'], message: '实验方案名称须各不相同。' },
  )

export function materializeTraceLab({
  title,
  prompt,
  stateLabel,
  scenarios,
}: z.infer<typeof traceLab>) {
  const config: ConfiguredLab = {
    graph: {
      layout: 'relations',
      nodes: [{ id: 'observed', kind: 'variable', label: stateLabel }],
      edges: [],
    },
    inputs: [],
    scenarios: scenarios.map(({ label, code, steps }, index) => ({
      id: 'scenario-' + (index + 1),
      label,
      code,
      steps: steps.map(({ line, label, state, output }) => ({
        line,
        label,
        actions: [
          {
            op: 'assign',
            to: 'observed',
            from: { kind: 'value', value: state },
          },
          ...(output === null
            ? []
            : [
                {
                  op: 'log' as const,
                  value: {
                    kind: 'value' as const,
                    value: typeof output === 'object' ? null : output,
                  },
                },
              ]),
        ],
      })),
    })),
  }
  return {
    observations: [
      {
        stage: 'experiment' as const,
        block: {
          type: 'configured-lab',
          runner: 'state-steps',
          title,
          prompt,
          config,
        },
      },
    ],
    capabilityGaps: [],
  }
}
