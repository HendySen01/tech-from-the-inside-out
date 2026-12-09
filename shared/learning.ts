import { z } from 'zod/mini'
import { javascriptSourceLimit } from './javascript-limits.ts'
import { javascript } from './javascript.ts'
import { javascriptOutlineLessons } from './javascript-outline.ts'
import { moduleOneQuizzes } from './module-one-quizzes.ts'
import { presetIds, type PresetId } from './simulation.ts'

export const learningCourse = {
  course: javascript.slug,
  version: javascript.version,
}
export type LessonId =
  (typeof javascript.lessons)[number]['id'] | `lesson-${string}`
export const lessonIds = javascriptOutlineLessons.map(
  ({ id }) => id as LessonId,
)

export const quizzes = {
  ...moduleOneQuizzes,
  'reference-understanding': {
    lesson: 'check',
    title: '理解题',
    options: [
      { id: 'object-a', label: '对象 A 的 count' },
      { id: 'b-binding', label: '只有 b 的变量绑定' },
      { id: 'both-objects', label: 'a 和 b 的两个对象' },
    ],
  },
  'nested-output': {
    lesson: 'check',
    title: '输出预测',
    options: [
      { id: 'one-two', label: '1 2' },
      { id: 'two-two', label: '2 2' },
      { id: 'one-one', label: '1 1' },
    ],
  },
  'call-stack-output': {
    lesson: 'call-stack',
    title: '先预测输出',
    options: [
      { id: 'six', label: '6' },
      { id: 'seven', label: '7' },
      { id: 'eight', label: '8' },
    ],
  },
  'scope-output': {
    lesson: 'scope',
    title: '先预测输出',
    options: [
      { id: 'eight', label: '8' },
      { id: 'twelve', label: '12' },
      { id: 'reference-error', label: '抛出 ReferenceError' },
    ],
  },
} as const

export type QuizId = keyof typeof quizzes
export const quizIds = Object.keys(quizzes) as QuizId[]
export function isQuizChoice(quiz: QuizId, choice: string) {
  return quizzes[quiz].options.some(({ id }) => id === choice)
}

export const labLessons: Record<PresetId, LessonId> = {
  primitive: 'values',
  alias: 'references',
  copy: 'references',
  rebind: 'references',
  nested: 'copies',
  'nested-copy': 'copies',
  'call-stack': 'call-stack',
  'lexical-scope': 'scope',
  'value-types': 'value-types',
  'primitive-object': 'primitive-object',
  conversion: 'conversion',
  'deep-copy': 'deep-copy',
  'cart-review': 'check',
}

export const experiments = {
  'primitive-values': ['primitive'],
  'reference-operations': ['alias', 'copy', 'rebind'],
  'nested-copying': ['nested', 'nested-copy'],
  'stack-walkthrough': ['call-stack'],
  'scope-lookup': ['lexical-scope'],
  'type-labels': ['value-types'],
  'value-vs-property': ['primitive-object'],
  'input-conversion': ['conversion'],
  'snapshot-path': ['deep-copy'],
  'cart-draft': ['cart-review'],
  lab: presetIds,
} satisfies Record<string, readonly PresetId[]>

export type ExperimentId = keyof typeof experiments
const experimentIds = Object.keys(experiments) as ExperimentId[]
export const learningTextLimit = 12_000
export const practiceId = 'copy-practice'
export const practices = {
  [practiceId]: 'check',
  'stack-practice': 'call-stack',
  'scope-practice': 'scope',
  'types-practice': 'value-types',
  'binding-practice': 'values',
  'primitive-practice': 'primitive-object',
  'conversion-practice': 'conversion',
  'identity-practice': 'references',
  'spread-practice': 'copies',
  'deep-practice': 'deep-copy',
  'cart-practice': 'check',
} as const satisfies Record<string, LessonId>
type PracticeId = keyof typeof practices
export const practiceIds = Object.keys(practices) as PracticeId[]
const storedText = (limit: number) =>
  z.string().check(
    z.maxLength(limit),
    z.refine((value) => {
      try {
        encodeURIComponent(value)
        return !value.includes('\0')
      } catch {
        return false
      }
    }),
  )

const text = storedText(learningTextLimit)
const lesson = z.enum(lessonIds)
const positiveVersion = z.int().check(z.positive(), z.maximum(2_147_483_647))
const activityId = z
  .string()
  .check(z.maxLength(64), z.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))
export const codingProgress = z.strictObject({
  source: storedText(javascriptSourceLimit),
  summary: z.nullable(
    z
      .strictObject({
        passed: z.int().check(z.nonnegative(), z.maximum(16)),
        total: z.int().check(z.positive(), z.maximum(16)),
      })
      .check(z.refine(({ passed, total }) => passed <= total)),
  ),
})
export type CodingProgress = z.infer<typeof codingProgress>
export const codingLearningChange = z.strictObject({
  kind: z.literal('coding-challenge'),
  lesson,
  block: activityId,
  version: positiveVersion,
  edition: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('bundled') }),
    z.strictObject({ kind: z.literal('release'), revision: positiveVersion }),
    z.strictObject({ kind: z.literal('draft'), revision: positiveVersion }),
  ]),
  progress: codingProgress,
})
export type CodingLearningChange = z.infer<typeof codingLearningChange>

const preset = z.enum(presetIds)
const completion = z.strictObject({
  kind: z.literal('completion'),
  lesson,
  done: z.boolean(),
})
const position = z.strictObject({
  kind: z.literal('position'),
  target: z.discriminatedUnion('page', [
    z.strictObject({ page: z.literal('classroom'), lesson }),
    z.strictObject({ page: z.literal('playground'), preset }),
  ]),
})
const answer = z
  .strictObject({
    kind: z.literal('answer'),
    question: z.enum(quizIds),
    choice: z.nullable(z.string().check(z.maxLength(32))),
  })
  .check(
    z.refine(
      ({ question, choice }) =>
        choice === null || isQuizChoice(question, choice),
    ),
  )
const practice = z.strictObject({
  kind: z.literal('practice'),
  practice: z.optional(z.enum(practiceIds)),
  text,
})
const draft = z.strictObject({
  kind: z.literal('draft'),
  preset,
  text: z.nullable(text),
})
const experiment = z
  .strictObject({
    kind: z.literal('experiment'),
    experiment: z.enum(experimentIds),
    preset,
  })
  .check(
    z.refine(({ experiment, preset }) =>
      (experiments[experiment] as readonly PresetId[]).includes(preset),
    ),
  )

export const learningChange = z.discriminatedUnion('kind', [
  completion,
  position,
  answer,
  practice,
  codingLearningChange,
  draft,
  experiment,
])
export type LearningChange = z.infer<typeof learningChange>
export type LearningPosition = z.infer<typeof position>['target']
export const importableChange = z.discriminatedUnion('kind', [
  completion,
  answer,
  practice,
  codingLearningChange,
])

export const courseQuery = z.strictObject({
  course: z.string().check(z.minLength(1), z.maxLength(80)),
  version: z.int().check(z.positive(), z.maximum(2_147_483_647)),
})
export type CourseQuery = z.infer<typeof courseQuery>

export const learningOperation = z.strictObject({
  id: z.uuid(),
  baseRevision: z.int().check(z.nonnegative(), z.maximum(2_147_483_646)),
  change: learningChange,
})
export type LearningOperation = z.infer<typeof learningOperation>
export const learningWrite = z.discriminatedUnion('action', [
  z.extend(courseQuery, {
    action: z.literal('save'),
    operation: learningOperation,
  }),
  z.extend(courseQuery, {
    action: z.literal('import'),
    changes: z
      .array(importableChange)
      .check(
        z.minLength(1),
        z.maxLength(lessonIds.length + quizIds.length + practiceIds.length),
      ),
  }),
])

export function learningKey(change: LearningChange) {
  switch (change.kind) {
    case 'completion':
      return `completion:${change.lesson}`
    case 'position':
      return 'position'
    case 'answer':
      return `answer:${change.question}`
    case 'practice':
      return `practice:${change.practice ?? practiceId}`
    case 'coding-challenge': {
      const edition = change.edition
      return `coding-challenge:${edition.kind}:${'revision' in edition ? edition.revision : 0}:${change.lesson}:${change.block}:${change.version}`
    }
    case 'draft':
      return `draft:${change.preset}`
    case 'experiment':
      return `experiment:${change.experiment}:${change.preset}`
  }
}

export type LearningRecord = {
  key: string
  revision: number
  change: LearningChange
  output: string | null
  updatedAt: string
}

export type QuizAttempt = {
  number: number
  choice: string
  score: number
  submittedAt: string
}
export type QuizHistory = { first?: QuizAttempt; recent: QuizAttempt[] }
export type LearningSnapshot = {
  owner: string
  scope: string
  records: LearningRecord[]
  history: Partial<Record<QuizId, QuizHistory>>
  courseComplete: boolean
}
