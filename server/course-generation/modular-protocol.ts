import { createHash } from 'node:crypto'
import { z } from 'zod'
import { teachingBlock } from '../../shared/teaching/schema.ts'
import { technicalReferences, type GenerationLesson } from './catalog.ts'
import { configuredExamples } from './configured-examples.ts'
import {
  gaps,
  linkableLessons,
  objectiveIndices,
  requireItems,
  requireSafeText,
  stages,
} from './protocol.ts'

export const modularVersion = 'javascript-modular-v1'
export const units = ['plan', 'body', 'lab', 'assessment'] as const
export const unitSchema = z.enum(units)
export type Unit = z.infer<typeof unitSchema>
export type ModelUnit = Unit | 'body-and-lab'

const line = z.string().trim().min(1).max(300)
const plan = z.strictObject({
  additionalObjectives: z.array(line).max(5),
  priorKnowledge: z.array(line).max(6),
  durationMinutes: z.number().int().min(5).max(120),
  scenario: line,
})
export type Plan = z.infer<typeof plan>

type PartItem = {
  stage: (typeof stages)[number]
  block: Record<string, unknown> & { type: string }
  correctOptionIndex?: number
  objectiveIndices?: number[]
}

function items(
  stage: PartItem['stage'],
  types: string[],
  min: number,
  max: number,
) {
  return z
    .array(
      z.union(
        teachingBlock.def.options.flatMap((source) => {
          const type = source.def.shape.type.def.values[0]
          if (!types.includes(type)) return []
          // Nested graph/register IDs describe references in the model's own experiment.
          // Outer block, activity and option IDs are allocated by the assembler.
          const shape = Object.fromEntries(
            Object.entries(source.shape).filter(
              ([key]) =>
                !['id', 'questionId', 'practiceId', 'experimentId'].includes(
                  key,
                ),
            ),
          ) as Record<string, z.ZodType>
          const question = type === 'quiz' || type === 'prediction'
          if (question)
            shape.options = z
              .array(
                z.strictObject({
                  label: z.string().min(1).max(180),
                }),
              )
              .min(2)
              .max(6)
          return [
            z.strictObject({
              stage: z.literal(stage),
              block: z.strictObject({ ...shape, type: z.literal(type) }),
              ...(question
                ? { correctOptionIndex: z.number().int().min(0).max(5) }
                : {}),
              ...(question || type === 'practice' ? { objectiveIndices } : {}),
            }),
          ]
        }),
      ),
    )
    .min(min)
    .max(max) as unknown as z.ZodType<PartItem[]>
}

const body = z.strictObject({
  opening: items('understand', ['explanation', 'code'], 1, 3),
  explanation: items(
    'explain',
    ['explanation', 'code', 'comparison-table'],
    1,
    3,
  ),
  summary: items('review', ['summary'], 1, 1),
})
const lab = z.strictObject({
  observations: items(
    'experiment',
    ['configured-lab', 'configured-diagram', 'concept'],
    1,
    3,
  ),
  capabilityGaps: gaps,
})
const assessment = z.strictObject({
  prediction: items('predict', ['prediction'], 1, 2),
  practice: items('build', ['practice'], 1, 2),
  review: items('review', ['quiz'], 1, 3),
})
const compact = z.strictObject({ body, lab })
export const unitSchemas = {
  plan,
  body,
  lab,
  assessment,
  'body-and-lab': compact,
}

type ModelParts = {
  plan: Plan
  body: z.infer<typeof body>
  lab: z.infer<typeof lab>
  assessment: z.infer<typeof assessment>
}
export type Parts = Partial<ModelParts>

export function materialize(entries: PartItem[]) {
  return entries.map(
    ({ block, correctOptionIndex, objectiveIndices, stage }, index) => {
      const id = 'part-' + (index + 1)
      const question = block.type === 'quiz' || block.type === 'prediction'
      const options = question
        ? (block.options as { label: string }[]).map((option, i) => ({
            ...option,
            id: 'option-' + (i + 1),
          }))
        : undefined
      const parsed = teachingBlock.parse({
        ...block,
        id,
        ...(question && { questionId: id, options }),
        ...(block.type === 'practice' && { practiceId: id }),
        ...(block.type === 'configured-lab' && { experimentId: id }),
      })
      const correctOption =
        correctOptionIndex === undefined
          ? undefined
          : options?.[correctOptionIndex]?.id
      return {
        stage,
        block: parsed,
        ...(objectiveIndices && { objectiveIndices }),
        ...(correctOption && { correctOption }),
      }
    },
  )
}

function objectiveList(target: GenerationLesson, planning: Plan) {
  return [target.objective, ...planning.additionalObjectives]
}

export function validateUnit(
  raw: string,
  unit: ModelUnit,
  target: GenerationLesson,
  planning?: Plan,
): Parts {
  const json: unknown = JSON.parse(raw)
  requireSafeText(json)
  if (unit === 'plan') {
    const result = plan.parse(json)
    const objectives = objectiveList(target, result)
    if (
      new Set(objectives).size !== objectives.length ||
      (target.prerequisites.length && !result.priorKnowledge.length)
    )
      throw new Error('教学规划须使用不同的知识目标并说明先备知识。')
    return { plan: result }
  }
  if (!planning) throw new Error('须先完成教学规划。')
  const count = objectiveList(target, planning).length
  const check = (entries: PartItem[]) =>
    requireItems(materialize(entries), target, count)
  const checkBody = (value: ModelParts['body']) =>
    check([...value.opening, ...value.explanation, ...value.summary])
  const checkLab = (value: ModelParts['lab']) => {
    check(value.observations)
    if (
      !value.observations.some(
        ({ block }) => block.type === 'configured-lab',
      ) &&
      (!value.capabilityGaps.length ||
        !value.observations.some(({ block }) => block.type === 'concept'))
    )
      throw new Error('缺少参数化实验时须给出可操作的手工推演与能力缺口。')
  }
  if (unit === 'body-and-lab') {
    const result = compact.parse(json)
    checkBody(result.body)
    checkLab(result.lab)
    return result
  }
  if (unit === 'body') {
    const result = body.parse(json)
    checkBody(result)
    return { body: result }
  }
  if (unit === 'lab') {
    const result = lab.parse(json)
    checkLab(result)
    return { lab: result }
  }
  const result = assessment.parse(json)
  const entries = [...result.prediction, ...result.practice, ...result.review]
  check(entries)
  if (
    new Set(entries.flatMap(({ objectiveIndices }) => objectiveIndices ?? []))
      .size !== count
  )
    throw new Error('预测题、实践与理解题须覆盖所有学习目标。')
  return { assessment: result }
}

export function assembledParts(parts: ModelParts, target: GenerationLesson) {
  const { plan, body, lab, assessment } = parts
  return {
    schemaVersion: 1,
    objectives: objectiveList(target, plan),
    priorKnowledge: plan.priorKnowledge,
    durationMinutes: plan.durationMinutes,
    capabilityGaps: lab.capabilityGaps,
    items: materialize([
      ...body.opening,
      ...assessment.prediction,
      ...lab.observations,
      ...body.explanation,
      ...assessment.practice,
      ...body.summary,
      ...assessment.review,
    ]),
  }
}

const instructions = {
  plan: '给出贯穿全课的最小场景、可观察动作与可练习的附加目标。首要目标由程序填入，无需复述。',
  body: '从场景引出预测，代码和注释保留悬念。以同一案例逐步解释可观察机制，最后总结。代码只作展示。',
  lab: '设计有可调输入的受控实验，使用清晰的图、真实的源码行序和观察结果。若能力缺失，提供 concept.steps 手工推演并注明缺口。示例仅供字段参考。',
  assessment:
    '围绕场景编写预测、实作及理解题。选择题在外层填入从 0 开始的 correctOptionIndex。用从 0 开始的 objectiveIndices 标出每道题实际要求；所有目标须被覆盖。提供可独立核对的代码或推理。',
}

export function modularPrompt(
  target: GenerationLesson,
  unit: ModelUnit,
  planning?: Plan,
) {
  const includesLab = unit === 'lab' || unit === 'body-and-lab'
  const outputSchema = z.toJSONSchema(unitSchemas[unit], { io: 'input' })
  const system = [
    '为 Tech from the Inside Out 编写中文 JavaScript 课件。返回一个符合 Schema 的 json 对象，使用纯文本和注册字段。',
    unit === 'body-and-lab'
      ? instructions.body + '\n' + instructions.lab
      : instructions[unit],
    '正文代码和图解仅用于教学展示。只能链接至 links 列出的课节。不要填写块、活动或选项 ID。',
  ].join('\n')
  const {
    title,
    objective,
    focus,
    misconception,
    experiment,
    application,
    prerequisites,
  } = target
  const user = JSON.stringify({
    unit,
    target: {
      title,
      objective,
      focus,
      misconception,
      experiment,
      application,
      prerequisites,
    },
    planning: planning && {
      scenario: planning.scenario,
      objectives: objectiveList(target, planning),
    },
    links: linkableLessons(target),
    references: technicalReferences(target),
    example: includesLab ? configuredExamples.inventory : undefined,
    schema: z.toJSONSchema(unitSchemas[unit], { io: 'input', reused: 'ref' }),
  })
  const contextHash = createHash('sha256')
    .update(system)
    .update('\0')
    .update(user)
    .digest('hex')
  return { prompt: { system, user, contextHash }, outputSchema }
}
