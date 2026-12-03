import {
  type TeachingLesson,
  teachingLessonSchema,
} from '../../shared/teaching/schema.ts'
import type { GenerationLesson } from './catalog.ts'
import type { Checkpoint } from './modular.ts'
import { materialize } from './modular-protocol.ts'

export function checkpointPreview(
  checkpoint: Checkpoint,
  target: GenerationLesson,
) {
  const { plan, assessment, lab } = checkpoint.parts
  if (!plan) return
  const body = checkpoint.bodyEdit ?? checkpoint.parts.body
  const written = body
    ? materialize(
        [...body.opening, ...body.explanation, ...body.summary],
        'part-body',
      )
    : []
  const tested = assessment
    ? materialize(
        [
          ...assessment.prediction,
          ...assessment.practice,
          ...assessment.review,
        ],
        'part-assessment',
      )
    : []
  const experiments = materialize(lab?.observations ?? [], 'part-lab')
  const items = [...written, ...tested, ...experiments]
  const blocks = [
    'understand',
    'predict',
    'experiment',
    'explain',
    'build',
    'review',
  ].flatMap((stage) =>
    items.filter((item) => item.stage === stage).map(({ block }) => block),
  )
  const metadata = {
    id: target.id,
    title: target.title,
    objectives: [target.objective, ...plan.additionalObjectives],
    prerequisites: target.prerequisites,
    priorKnowledge: plan.priorKnowledge,
    durationMinutes: plan.durationMinutes,
  } satisfies Omit<TeachingLesson, 'blocks'>
  return {
    runId: checkpoint.id,
    plan,
    objectives: metadata.objectives,
    lesson: blocks.length
      ? teachingLessonSchema.parse({ ...metadata, blocks })
      : undefined,
    items: items.map(({ block, stage }) => ({
      id: block.id,
      stage,
      editable: block.id.startsWith('part-body-'),
    })),
    grading: Object.fromEntries(
      tested.flatMap(({ block, correctOption }) =>
        'questionId' in block && correctOption
          ? [[block.questionId, correctOption]]
          : [],
      ),
    ),
  }
}
