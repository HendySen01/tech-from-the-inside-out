import { z } from 'zod/mini'
import { codingChallengeSchema } from './coding-challenge.ts'
import { presetIds, presets } from '../simulation.ts'
import { configuredGraph, configuredLab } from './configured-lab.ts'

export const teachingSchemaVersion = 1
export const teachingId = z
  .string()
  .check(z.maxLength(64), z.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))
const shortText = z.string().check(z.minLength(1), z.maxLength(300))
const prose = z.string().check(z.minLength(1), z.maxLength(4000))
const codeSource = z.string().check(z.minLength(1), z.maxLength(12_000))
const version = z.int().check(z.positive(), z.maximum(2_147_483_647))
const preset = z.enum(presetIds)

const inlineSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('text'), text: prose }),
  z.strictObject({ kind: z.literal('code'), text: shortText }),
  z.strictObject({
    kind: z.literal('lesson-link'),
    text: shortText,
    lessonId: teachingId,
  }),
])
const richText = z.array(inlineSchema).check(z.minLength(1), z.maxLength(50))
const paragraphs = z.array(richText).check(z.minLength(1), z.maxLength(20))
const codeSample = z.strictObject({ language: teachingId, source: codeSource })
const option = z.strictObject({ id: teachingId, label: shortText })
const options = z.array(option).check(
  z.minLength(2),
  z.maxLength(8),
  z.refine(
    (choices) =>
      new Set(choices.map(({ id }) => id)).size === choices.length &&
      new Set(choices.map(({ label }) => label)).size === choices.length,
  ),
)

const analysis = z.strictObject({
  label: shortText,
  body: richText,
  sample: z.optional(codeSample),
})
const questionFields = {
  id: teachingId,
  questionId: teachingId,
  title: shortText,
  question: shortText,
  options,
  // The messages describe how to teach after a response. The answer key is private.
  correctFeedback: shortText,
  hint: shortText,
  analysis,
}
const comparisonItem = z.strictObject({
  label: z.optional(shortText),
  description: richText,
})

export const teachingBlock = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('explanation'),
    id: teachingId,
    title: z.optional(shortText),
    paragraphs,
  }),
  z
    .strictObject({
      type: z.literal('concept'),
      id: teachingId,
      title: shortText,
      paragraphs: z.optional(paragraphs),
      steps: z.optional(paragraphs),
    })
    .check(z.refine(({ paragraphs, steps }) => Boolean(paragraphs || steps))),
  z.strictObject({
    type: z.literal('code'),
    id: teachingId,
    title: z.optional(shortText),
    sample: codeSample,
  }),
  z
    .strictObject({
      type: z.literal('diagram'),
      id: teachingId,
      title: shortText,
      preset,
      step: z.int().check(z.nonnegative()),
    })
    .check(
      z.refine(({ preset, step }) => step < presets[preset].frames.length),
    ),
  z.strictObject({
    type: z.literal('experiment'),
    id: teachingId,
    experimentId: teachingId,
    runner: z.literal('step-simulation'),
    title: shortText,
    prompt: prose,
    modes: z.array(preset).check(
      z.minLength(1),
      z.maxLength(presetIds.length),
      z.refine((modes) => new Set(modes).size === modes.length),
    ),
  }),
  z.strictObject({
    type: z.literal('comparison'),
    id: teachingId,
    title: z.optional(shortText),
    cases: z.array(comparisonItem).check(z.minLength(2), z.maxLength(10)),
  }),
  z.strictObject({
    type: z.literal('configured-diagram'),
    id: teachingId,
    title: shortText,
    graph: configuredGraph,
  }),
  z.strictObject({
    type: z.literal('configured-lab'),
    id: teachingId,
    experimentId: teachingId,
    runner: z.literal('state-steps'),
    title: shortText,
    prompt: prose,
    config: configuredLab,
  }),
  z.strictObject({
    type: z.literal('value-classifier'),
    id: teachingId,
    title: shortText,
    prompt: shortText,
  }),
  z.strictObject({
    type: z.literal('comparison-table'),
    id: teachingId,
    title: shortText,
    headings: z.tuple([shortText, shortText, shortText]),
    rows: z
      .array(z.tuple([richText, richText, richText]))
      .check(z.minLength(2), z.maxLength(10)),
  }),
  z.strictObject({ type: z.literal('quiz'), ...questionFields }),
  z.strictObject({
    type: z.literal('prediction'),
    ...questionFields,
    sample: codeSample,
    guidance: z.optional(shortText),
  }),
  z
    .strictObject({
      type: z.literal('coding-challenge'),
      id: teachingId,
      version,
      challenge: codingChallengeSchema,
      starterFailures: z
        .array(teachingId)
        .check(z.minLength(1), z.maxLength(16)),
    })
    .check(
      z.refine(
        ({ challenge, starterFailures }) =>
          new Set(starterFailures).size === starterFailures.length &&
          starterFailures.every((id) =>
            challenge.plan.tests.some((test) => test.id === id),
          ),
      ),
    ),
  z.strictObject({
    type: z.literal('practice'),
    id: teachingId,
    practiceId: teachingId,
    title: shortText,
    prompt: richText,
    responseLabel: shortText,
    sample: z.optional(codeSample),
    analysis: z.optional(analysis),
  }),
  z.strictObject({
    type: z.literal('analysis'),
    id: teachingId,
    disclosure: analysis,
  }),
  z.strictObject({
    type: z.literal('knowledge'),
    id: teachingId,
    title: shortText,
    links: z
      .array(z.strictObject({ lessonId: teachingId, label: shortText }))
      .check(z.minLength(1), z.maxLength(20)),
  }),
  z.strictObject({
    type: z.literal('summary'),
    id: teachingId,
    title: shortText,
    points: paragraphs,
  }),
])

const action = z.discriminatedUnion('target', [
  z.strictObject({ target: z.literal('paths'), label: shortText }),
  z.strictObject({ target: z.literal('playground'), label: shortText, preset }),
])

export const teachingLessonSchema = z.strictObject({
  id: teachingId,
  title: shortText,
  durationMinutes: z.optional(z.int().check(z.positive())),
  objectives: z.array(shortText).check(z.minLength(1), z.maxLength(16)),
  priorKnowledge: z.optional(z.array(shortText).check(z.maxLength(16))),
  prerequisites: z.array(teachingId).check(z.maxLength(30)),
  blocks: z.array(teachingBlock).check(z.minLength(1), z.maxLength(100)),
  actions: z.optional(z.array(action).check(z.maxLength(4))),
})
const courseSchema = z.strictObject({
  schemaVersion: z.literal(teachingSchemaVersion),
  course: z.strictObject({
    id: teachingId,
    version,
    title: shortText,
  }),
  modules: z
    .array(
      z.strictObject({
        id: teachingId,
        title: shortText,
        introduction: z.strictObject({
          label: shortText,
          mark: z.optional(shortText),
          heading: shortText,
          description: prose,
        }),
        lessons: z
          .array(teachingLessonSchema)
          .check(z.minLength(1), z.maxLength(100)),
      }),
    )
    .check(z.minLength(1), z.maxLength(16)),
})

export type TeachingCourse = z.infer<typeof courseSchema>
export type TeachingLesson = z.infer<typeof teachingLessonSchema>
export type TeachingBlock = z.infer<typeof teachingBlock>
export type BlockOf<K extends TeachingBlock['type']> = Extract<
  TeachingBlock,
  { type: K }
>
export type InlineContent = z.infer<typeof inlineSchema>
export type LessonAnalysis = z.infer<typeof analysis>
export type CodeSample = z.infer<typeof codeSample>
export type LessonAddress = {
  draftRevision?: number
  course: TeachingCourse['course']
  lessonId: string
  released?: boolean
}

type ValidationError = { ok: false; message: string; path?: string }

export function blockLinks(block: TeachingBlock): string[] {
  const fromText = (text: InlineContent[]) =>
    text.flatMap((item) => (item.kind === 'lesson-link' ? [item.lessonId] : []))
  switch (block.type) {
    case 'explanation':
      return block.paragraphs.flatMap(fromText)
    case 'concept':
      return [...(block.paragraphs ?? []), ...(block.steps ?? [])].flatMap(
        fromText,
      )
    case 'comparison':
      return block.cases.flatMap(({ description }) => fromText(description))
    case 'comparison-table':
      return block.rows.flat(1).flatMap(fromText)
    case 'quiz':
    case 'prediction':
      return fromText(block.analysis.body)
    case 'practice':
      return [
        ...fromText(block.prompt),
        ...fromText(block.analysis?.body ?? []),
      ]
    case 'analysis':
      return fromText(block.disclosure.body)
    case 'knowledge':
      return block.links.map(({ lessonId }) => lessonId)
    case 'summary':
      return block.points.flatMap(fromText)
    default:
      return []
  }
}

function relationshipError(data: TeachingCourse) {
  const modules = new Set<string>()
  const lessons = new Set<string>()
  const activities = new Set<string>()
  for (const module of data.modules) {
    if (modules.has(module.id)) return `模块 ID 重复（${module.id}）。`
    modules.add(module.id)
    for (const lesson of module.lessons) {
      if (lessons.has(lesson.id)) return `课节 ID 重复（${lesson.id}）。`
      lessons.add(lesson.id)
      const blocks = new Set<string>()
      for (const block of lesson.blocks) {
        if (blocks.has(block.id))
          return `课节 ${lesson.id} 的内容块 ID 重复（${block.id}）。`
        blocks.add(block.id)
        const activity =
          block.type === 'quiz' || block.type === 'prediction'
            ? `question:${block.questionId}`
            : block.type === 'practice'
              ? `practice:${block.practiceId}`
              : block.type === 'experiment' || block.type === 'configured-lab'
                ? `experiment:${block.experimentId}`
                : undefined
        if (activity && activities.has(activity))
          return `活动 ID 重复（${activity}）。`
        if (activity) activities.add(activity)
      }
    }
  }
  for (const lesson of data.modules.flatMap(({ lessons }) => lessons)) {
    if (
      lesson.prerequisites.some((id) => id === lesson.id || !lessons.has(id))
    ) {
      return `课节 ${lesson.id} 的前置课节无效。`
    }
    if (lesson.blocks.flatMap(blockLinks).some((id) => !lessons.has(id))) {
      return `课节 ${lesson.id} 指向了不存在的课节。`
    }
  }
}

export function validateCourse(
  value: unknown,
  expected?: Pick<TeachingCourse['course'], 'id' | 'version'>,
): { ok: true; data: TeachingCourse } | ValidationError {
  const result = courseSchema.safeParse(value)
  if (!result.success) {
    const issue = result.error.issues[0]
    const path = issue?.path.join('.')
    return {
      ok: false,
      message:
        path === 'schemaVersion'
          ? '课程格式版本不受支持。'
          : '课程内容有无效数据或未知内容块。',
      path,
    }
  }
  const { data } = result
  if (
    expected &&
    (data.course.id !== expected.id || data.course.version !== expected.version)
  ) {
    return { ok: false, message: '找不到请求的课程版本。' }
  }
  const error = relationshipError(data)
  return error ? { ok: false, message: error } : { ok: true, data }
}
