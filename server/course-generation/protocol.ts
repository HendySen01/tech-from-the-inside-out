import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { referenceSchema } from '../../shared/studio-references.ts'
import {
  blockLinks,
  teachingBlock,
  teachingId,
  teachingLessonSchema,
  teachingSchemaVersion,
  type TeachingBlock,
} from '../../shared/teaching/schema.ts'
import {
  acceptedLessons,
  generationCatalog,
  technicalReferences,
  type GenerationLesson,
} from './catalog.ts'
import { authoringGuidance, authoringStandard } from './authoring-standard.ts'
import example from '../../shared/teaching/examples/scope-generation.json' with { type: 'json' }
import { configuredExamples } from './configured-examples.ts'

export const promptVersion = 'javascript-lesson-v4'
export const stages = [
  'understand',
  'predict',
  'experiment',
  'explain',
  'build',
  'review',
] as const
const stageTypes = {
  understand: [
    'explanation',
    'concept',
    'code',
    'comparison',
    'comparison-table',
    'value-classifier',
    'diagram',
    'configured-diagram',
  ],
  predict: ['prediction', 'quiz'],
  experiment: [
    'experiment',
    'configured-lab',
    'diagram',
    'configured-diagram',
    'concept',
  ],
  explain: [
    'explanation',
    'concept',
    'code',
    'diagram',
    'configured-diagram',
    'comparison',
    'comparison-table',
    'analysis',
  ],
  build: ['practice', 'coding-challenge'],
  review: ['summary', 'knowledge', 'quiz'],
} satisfies Record<(typeof stages)[number], TeachingBlock['type'][]>

const line = z.string().trim().min(1).max(300)
export const gaps = z.array(line).max(6)
export const objectiveIndices = z
  .array(z.number().int().min(0).max(5))
  .min(1)
  .max(6)
const blockSchemas = (types: readonly string[]) =>
  z.union(
    teachingBlock.def.options.filter((block) =>
      types.includes(block.def.shape.type.def.values[0]),
    ),
  )
const stageItem = (
  stage: (typeof stages)[number],
  types = stageTypes[stage],
) => ({
  stage: z.literal(stage),
  block: blockSchemas(types),
})
const answer = { correctOption: teachingId, objectiveIndices }
const item = z.union([
  z.strictObject(stageItem('understand')),
  z.strictObject({ ...stageItem('predict'), ...answer }),
  z.strictObject(stageItem('experiment')),
  z.strictObject(stageItem('explain')),
  z.strictObject({ ...stageItem('build', ['practice']), objectiveIndices }),
  z.strictObject(stageItem('review', ['summary', 'knowledge'])),
  z.strictObject({ ...stageItem('review', ['quiz']), ...answer }),
])
const authorItem = z.union([
  item,
  z.strictObject({
    ...stageItem('build', ['coding-challenge']),
    objectiveIndices,
  }),
])
type GenerationItem = z.infer<typeof authorItem>
const digest = z.string().regex(/^[a-f0-9]{64}$/)
const outputHeader = {
  schemaVersion: z.literal(teachingSchemaVersion),
  capabilityGaps: gaps,
}
const fullOutput = z.strictObject({
  ...outputHeader,
  objectives: z.array(line).min(1).max(6),
  priorKnowledge: z.array(line).max(6),
  durationMinutes: z.number().int().min(5).max(120),
  items: z.array(item).min(6).max(18),
})
const blockOutput = z.strictObject({ ...outputHeader, item })
const authorOutput = fullOutput.extend({
  items: z.array(authorItem).min(6).max(30),
})
const authorBlockOutput = blockOutput.extend({ item: authorItem })
export const counts = z
  .object({
    input: z.number().int().nonnegative(),
    output: z.number().int().nonnegative(),
    cachedInput: z.number().int().nonnegative().optional(),
    reasoning: z.number().int().nonnegative().optional(),
  })
  .refine(
    ({ input, cachedInput, output, reasoning }) =>
      (cachedInput === undefined || cachedInput <= input) &&
      (reasoning === undefined || reasoning <= output),
  )
export const attempt = z.strictObject({
  status: z.enum([
    'succeeded',
    'timeout',
    'cancelled',
    'network',
    'rate-limit',
    'upstream',
    'rejected',
    'truncated',
    'blank',
    'invalid-output',
    'oversized',
  ]),
  usage: counts.nullable(),
  estimatedUsd: z.number().nonnegative().nullable(),
  estimatedCny: z.number().nonnegative().nullable().optional(),
  elapsedMs: z.number().int().nonnegative().optional(),
  validation: z
    .enum(['json-error', 'schema-error', 'rules-error', 'passed'])
    .optional(),
  jsonFormat: z.enum(['raw-object', 'fence-extracted', 'invalid']).optional(),
  diagnostic: z.string().max(1500).optional(),
  response: z
    .strictObject({
      httpStatus: z.number().int().min(100).max(599).optional(),
      model: z.string().optional(),
      finishReason: z.string().optional(),
      reasoningReturned: z.boolean().optional(),
      textPartBytes: z.array(z.number().int().nonnegative()).optional(),
      rawFile: z.string().optional(),
      envelopeFile: z.string().optional(),
      errorFile: z.string().optional(),
      firstResponseMs: z.number().int().nonnegative().optional(),
      firstContentMs: z.number().int().nonnegative().optional(),
      lastDataAt: z.iso.datetime().optional(),
      requestId: z.string().optional(),
      responseId: z.string().optional(),
      interruption: z.string().optional(),
      outputLength: z.number().int().nonnegative().optional(),
    })
    .optional(),
})
export type Attempt = z.infer<typeof attempt>
const draftHeader = {
  schemaVersion: z.literal(teachingSchemaVersion),
  status: z.literal('draft'),
  review: z.enum(['pending', 'approved']),
  approvedBlocks: z.array(teachingId).min(1).max(30).optional(),
  origin: z
    .enum(['edited', 'author-edit', 'deterministic-revalidation'])
    .optional(),
  modularRun: z.uuid().optional(),
  course: z.literal('javascript'),
  revision: z.number().int().min(1).max(99999),
  createdAt: z.iso.datetime(),
  lesson: teachingLessonSchema,
  stages: z.array(z.enum(stages)).min(6).max(30),
  grading: z.record(teachingId, teachingId),
  objectiveCoverage: z.record(teachingId, objectiveIndices).optional(),
  capabilityGaps: gaps,
}
const generationMetadata = z.strictObject({
  provider: z.enum(['mock', 'deepseek']),
  model: line,
  promptVersion: line,
  contextHash: digest,
  targetBlock: z.nullable(teachingId),
  jobId: z.uuid(),
  attempts: z.array(attempt).min(1).max(3),
  references: z.array(referenceSchema).max(16).optional(),
  prefixHash: digest.optional(),
})
export const draftSchema = z.union([
  z.strictObject({
    ...draftHeader,
    generation: generationMetadata,
    authoredBy: z.never().optional(),
  }),
  z.strictObject({
    ...draftHeader,
    authoredBy: line,
    generation: z.never().optional(),
    objectiveCoverage: z.record(teachingId, objectiveIndices),
  }),
])
export type Draft = z.infer<typeof draftSchema>
export type ModelDraft = Extract<Draft, { generation: unknown }>

export type Generated = Pick<
  Draft,
  'lesson' | 'stages' | 'grading' | 'capabilityGaps' | 'objectiveCoverage'
>

export function requireUnprotected(prior?: Draft, blockId?: string) {
  if (!prior) return
  const protectedBlocks = prior.approvedBlocks ?? []
  if (
    prior.review === 'approved' ||
    (blockId ? protectedBlocks.includes(blockId) : protectedBlocks.length)
  )
    throw new Error('当前草稿包含已审核内容。可以修改尚未审核的单个内容块。')
}

const executableContent =
  /<\s*(?:\/?\s*[a-z][\w-]*(?=[\s/>])[^<>]*>|!|[?])|(?:&lt;|&#0*60;|&#x0*3c;)\s*\/?\s*[a-z]|(?:javascript|vbscript|data)\s*:|(?:\beval\s*\(|\b(?:child_process|node:vm)\b|\bdocument\.(?:write|writeln)\s*\(|\b(?:innerHTML|outerHTML)\s*=)|(?:curl|wget)[^\n]{0,150}\|\s*(?:sh|bash|pwsh)|\b(?:Invoke-Expression|EncodedCommand)\b|\brm\s+-rf\b/i

export function requireSafeText(value: unknown): void {
  if (
    typeof value === 'string' &&
    (!value.trim() ||
      executableContent.test(value) ||
      /\bFunction\s*\(/.test(value))
  )
    throw new Error('内容含空白字段或禁止的标记、脚本注入与危险执行指令。')
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      // Test inputs and expected values are bounded data, including empty strings.
      if (key === 'plan' && 'starter' in value && 'solution' in value) continue
      requireSafeText(child)
    }
  }
}

function questionBlock(block: TeachingBlock) {
  return block.type === 'quiz' || block.type === 'prediction'
    ? block
    : undefined
}

const reviewedLinks = acceptedLessons.map(({ id, title }) => ({ id, title }))

function linkableLessons(target: GenerationLesson) {
  return reviewedLinks.some(({ id }) => id === target.id)
    ? reviewedLinks
    : [...reviewedLinks, { id: target.id, title: target.title }]
}

function isAssessment(block: TeachingBlock) {
  return (
    block.type === 'practice' ||
    block.type === 'coding-challenge' ||
    Boolean(questionBlock(block))
  )
}

function checkObjectives(indices: number[], objectiveCount: number) {
  if (
    new Set(indices).size !== indices.length ||
    indices.some((index) => index >= objectiveCount)
  )
    throw new Error('练习引用了重复或不存在的学习目标。')
}

export function requireItems(
  items: readonly GenerationItem[],
  target: GenerationLesson,
  objectiveCount: number,
) {
  if (new Set(items.map(({ block }) => block.id)).size !== items.length)
    throw new Error('模型输出的内容块标识重复。')
  for (const entry of items) {
    const question = questionBlock(entry.block)
    if (
      question &&
      !question.options.some(
        ({ id }) => 'correctOption' in entry && id === entry.correctOption,
      )
    )
      throw new Error('每道题必须有一个有效的私有评分选项。')
    if ('objectiveIndices' in entry)
      checkObjectives(entry.objectiveIndices, objectiveCount)
    validateBlock(entry.block, entry.stage, target)
  }
}

function validateBlock(
  block: TeachingBlock,
  stage: Draft['stages'][number],
  target: GenerationLesson,
) {
  requireSafeText(block)
  if (!(stageTypes[stage] as TeachingBlock['type'][]).includes(block.type))
    throw new Error('内容块与教学环节不匹配。')
  const allowedPresets = target.presets.map(({ id }) => id)
  const requiredPresets =
    block.type === 'diagram'
      ? [block.preset]
      : block.type === 'experiment'
        ? block.modes
        : []
  if (
    requiredPresets.some((preset) => !allowedPresets.includes(preset)) ||
    (block.type === 'value-classifier' && target.id !== 'value-types')
  )
    throw new Error('课节使用了未获准的预设或分类图。')
  if (
    stage === 'experiment' &&
    block.type === 'concept' &&
    !block.steps?.length
  )
    throw new Error('手工推演需提供可逐步操作的步骤。')
  if (
    blockLinks(block).some(
      (id) => !linkableLessons(target).some((lesson) => lesson.id === id),
    )
  )
    throw new Error('课节链接目标不存在或尚无可预览正文。')
  const samples = 'sample' in block ? [block.sample] : []
  if ('analysis' in block) samples.push(block.analysis?.sample)
  if (block.type === 'analysis') samples.push(block.disclosure.sample)
  if (samples.some((sample) => sample && sample.language !== 'javascript'))
    throw new Error('JavaScript 课程仅允许 JavaScript 文本示例。')
}

function assignIdentity(
  entry: Pick<GenerationItem, 'block'> & { correctOption?: string },
  blockId: string,
  revision: number,
  grading: Draft['grading'],
) {
  const block = { ...entry.block, id: blockId }
  const activity = blockId + '-r' + revision
  if (block.type === 'quiz' || block.type === 'prediction') {
    block.questionId = activity + '-q'
    block.options = block.options.map(({ id, label }, index) => {
      const option = 'option-' + (index + 1)
      if (id === entry.correctOption) grading[block.questionId] = option
      return { id: option, label }
    })
  }
  if (block.type === 'coding-challenge') block.version = revision
  if (block.type === 'practice') block.practiceId = activity + '-p'
  if (block.type === 'experiment' || block.type === 'configured-lab')
    block.experimentId = activity + '-e'
  return block
}

export function validateGenerated(
  data: Generated,
  target: GenerationLesson,
  revision: number,
) {
  const {
    lesson,
    stages: order,
    grading,
    capabilityGaps,
    objectiveCoverage,
  } = data
  requireSafeText({ lesson, capabilityGaps })
  const parsed = teachingLessonSchema.safeParse(lesson)
  if (!parsed.success) throw new Error('课节结构不符合教学 Schema。')
  if (
    lesson.id !== target.id ||
    lesson.title !== target.title ||
    lesson.prerequisites.join(',') !== target.prerequisites.join(',') ||
    lesson.objectives[0] !== target.objective ||
    new Set(lesson.objectives).size !== lesson.objectives.length ||
    (target.prerequisites.length > 0 && !lesson.priorKnowledge?.length) ||
    lesson.actions
  )
    throw new Error('课节身份、目标或先修与正式总纲不一致。')
  if (
    lesson.blocks.length !== order.length ||
    stages.some((stage) => !order.includes(stage)) ||
    order.some(
      (stage, i) =>
        i > 0 && stages.indexOf(stage) < stages.indexOf(order[i - 1]),
    ) ||
    !lesson.blocks.some((block) => block.type === 'summary') ||
    !lesson.blocks.some(
      (block, index) =>
        order[index] === 'experiment' &&
        ['experiment', 'configured-lab', 'concept'].includes(block.type),
    )
  )
    throw new Error('教学闭环不完整或顺序有误。')
  if (
    !lesson.blocks.some(
      ({ type }) => type === 'experiment' || type === 'configured-lab',
    ) &&
    !capabilityGaps.length
  )
    throw new Error('缺少受控实验时须记录能力缺口。')
  if (new Set(lesson.blocks.map(({ id }) => id)).size !== lesson.blocks.length)
    throw new Error('内容块稳定标识重复。')
  const activities = new Set<string>()
  lesson.blocks.forEach((block, index) => {
    validateBlock(block, order[index], target)
    const blockId = block.id
    const blockNumber = new RegExp(
      '^draft-js-' + target.number + '-b([1-9][0-9]*)$',
    ).exec(blockId)
    if (
      !blockNumber ||
      Number(blockNumber[1]) > 100 ||
      (block.type === 'coding-challenge' && block.version > revision)
    )
      throw new Error('内容块稳定标识或版本无效。')
    const question = questionBlock(block)
    const activityId =
      question?.questionId ??
      (block.type === 'practice'
        ? block.practiceId
        : block.type === 'experiment' || block.type === 'configured-lab'
          ? block.experimentId
          : undefined)
    const kind = question ? 'q' : block.type === 'practice' ? 'p' : 'e'
    if (activityId) {
      const match = new RegExp(
        '^' + blockId + '-r([1-9][0-9]*)-' + kind + '$',
      ).exec(activityId)
      if (!match || Number(match[1]) > revision)
        throw new Error('活动稳定标识无效。')
    }
    if (question) {
      activities.add(question.questionId)
      if (
        question.options.some(({ id }, i) => id !== 'option-' + (i + 1)) ||
        !question.options.some(({ id }) => id === grading[question.questionId])
      )
        throw new Error('私有评分规则与题目选项不匹配。')
    }
  })
  if (Object.keys(grading).some((id) => !activities.has(id)))
    throw new Error('私有评分规则包含不存在的题目。')
  if (objectiveCoverage) {
    const assessed = lesson.blocks.filter(isAssessment)
    if (
      Object.keys(objectiveCoverage).length !== assessed.length ||
      assessed.some(({ id }) => !objectiveCoverage[id])
    )
      throw new Error('学习目标覆盖须对应每个练习块。')
    const covered = new Set<number>()
    for (const indices of Object.values(objectiveCoverage)) {
      checkObjectives(indices, lesson.objectives.length)
      indices.forEach((index) => covered.add(index))
    }
    if (covered.size !== lesson.objectives.length)
      throw new Error('至少一个学习目标未被练习覆盖。')
  }
}

export function applyOutput(
  raw: string,
  target: GenerationLesson,
  prior?: Draft,
  blockId?: string,
): Generated {
  if (prior && blockId)
    return applyBlockEdits([{ blockId, text: raw }], target, prior)
  return assembleOutput(JSON.parse(raw), target, (prior?.revision ?? 0) + 1)
}

export function applyBlockEdits(
  edits: { blockId: string; text: string }[],
  target: GenerationLesson,
  prior: Draft,
): Generated {
  const revision = prior.revision + 1
  const generated = edits.reduce<Generated>(
    (content, { blockId, text }) =>
      replaceBlock(text, target, content, blockId, revision),
    prior,
  )
  validateGenerated(generated, target, revision)
  return generated
}

function replaceBlock(
  raw: string,
  target: GenerationLesson,
  prior: Generated,
  blockId: string,
  revision: number,
): Generated {
  const index = prior.lesson.blocks.findIndex(({ id }) => id === blockId)
  const original = prior.lesson.blocks[index]
  const output = (
    original?.type === 'coding-challenge' ? authorBlockOutput : blockOutput
  ).parse(JSON.parse(raw))
  if (
    !original ||
    output.item.stage !== prior.stages[index] ||
    output.item.block.type !== original.type
  )
    throw new Error('单块再生成须保留原环节、类型及位置。')
  requireItems([output.item], target, prior.lesson.objectives.length)
  const grading = { ...prior.grading }
  const question = questionBlock(original)
  if (question) delete grading[question.questionId]
  const lesson = {
    ...prior.lesson,
    blocks: prior.lesson.blocks.map((block, i) =>
      i === index
        ? assignIdentity(output.item, blockId, revision, grading)
        : block,
    ),
  }
  return {
    lesson,
    grading,
    stages: prior.stages,
    capabilityGaps: [
      ...new Set([...prior.capabilityGaps, ...output.capabilityGaps]),
    ],
    objectiveCoverage:
      prior.objectiveCoverage && 'objectiveIndices' in output.item
        ? {
            ...prior.objectiveCoverage,
            [blockId]: output.item.objectiveIndices,
          }
        : prior.objectiveCoverage,
  }
}

export function assembleOutput(
  json: unknown,
  target: GenerationLesson,
  revision: number,
  prior?: Draft,
  authorRevision = false,
): Generated {
  const output = (authorRevision ? authorOutput : fullOutput).parse(json)
  requireItems(output.items, target, output.objectives.length)
  const grading: Draft['grading'] = {}
  const previousById = new Map(
    prior?.lesson.blocks.map((block) => [block.id, block]),
  )
  const preserveIds =
    authorRevision &&
    output.items.some(({ block }) => previousById.has(block.id))
  let nextId = Math.max(
    0,
    ...[...previousById.keys()].map((id) => Number(id.split('-b').at(-1))),
  )
  const ids = output.items.map(({ block }, index) =>
    preserveIds
      ? previousById.has(block.id)
        ? block.id
        : 'draft-js-' + target.number + '-b' + ++nextId
      : 'draft-js-' + target.number + '-b' + (index + 1),
  )
  const generated = {
    lesson: {
      id: target.id,
      title: target.title,
      objectives: output.objectives,
      priorKnowledge: output.priorKnowledge,
      prerequisites: target.prerequisites,
      durationMinutes: output.durationMinutes,
      blocks: output.items.map((entry, index) => {
        const block = assignIdentity(entry, ids[index], revision, grading)
        const previous = previousById.get(block.id)
        if (
          !previous ||
          previous.type !== block.type ||
          previous.id !== block.id
        )
          return block
        if (
          authorRevision &&
          block.type === 'configured-lab' &&
          previous.type === 'configured-lab' &&
          entry.block.type === 'configured-lab' &&
          entry.block.experimentId === previous.experimentId
        )
          return { ...block, experimentId: previous.experimentId }
        const activityKey = questionBlock(block)
          ? 'questionId'
          : block.type === 'practice'
            ? 'practiceId'
            : block.type === 'experiment' || block.type === 'configured-lab'
              ? 'experimentId'
              : undefined
        const previousQuestion = questionBlock(previous)
        const question = questionBlock(block)
        const sameAnswer =
          !previousQuestion ||
          !question ||
          prior?.grading[previousQuestion.questionId] ===
            grading[question.questionId]
        if (!sameAnswer) return block
        const comparable = activityKey
          ? {
              ...block,
              [activityKey]: (previous as unknown as Record<string, unknown>)[
                activityKey
              ],
            }
          : block
        if (
          block.type === 'coding-challenge' &&
          previous.type === 'coding-challenge' &&
          isDeepStrictEqual(previous, { ...block, version: previous.version })
        )
          return previous
        if (!isDeepStrictEqual(previous, comparable)) return block
        if (question && previousQuestion) {
          grading[previousQuestion.questionId] = grading[question.questionId]
          delete grading[question.questionId]
        }
        return previous
      }),
    },
    stages: output.items.map(({ stage }) => stage),
    capabilityGaps: output.capabilityGaps,
    grading,
    objectiveCoverage: Object.fromEntries(
      output.items.flatMap((entry, index) =>
        'objectiveIndices' in entry
          ? [[ids[index], entry.objectiveIndices]]
          : [],
      ),
    ),
  }
  validateGenerated(generated, target, revision)
  return generated
}

export const generationOutputSchema = (singleBlock: boolean) =>
  z.toJSONSchema(singleBlock ? blockOutput : fullOutput, { io: 'input' })

export { linkableLessons }

export function buildPrompt(
  target: GenerationLesson,
  prior?: Draft,
  blockId?: string,
  requireConfiguredLab = false,
) {
  const blockIndex =
    prior?.lesson.blocks.findIndex(({ id }) => id === blockId) ?? -1
  if (blockId && blockIndex < 0) throw new Error('草稿中找不到指定内容块。')
  const stage = blockId ? prior?.stages[blockIndex] : undefined
  const block = stage ? prior?.lesson.blocks[blockIndex] : undefined
  if (block?.type === 'coding-challenge')
    throw new Error('请在作者编辑器中修改编程练习并验证起始代码及参考实现。')
  const guidance =
    stage === 'experiment'
      ? [authoringGuidance.lab]
      : stage === 'predict' || stage === 'build'
        ? [authoringGuidance.assessment]
        : stage === 'review'
          ? [authoringGuidance.body, authoringGuidance.assessment]
          : stage
            ? [authoringGuidance.body]
            : Object.values(authoringGuidance)
  const system = [
    '你为 Tech from the Inside Out 编写中文 JavaScript 课件草稿。只输出一个 json 对象，不使用 Markdown 围栏。',
    authoringStandard,
    ...guidance,
    '用自然、准确的中文。开场给出最小场景、输入或代码，请学生先写预测。开场标题、正文、代码注释和图解都保留悬念；预测结果在实验逐步呈现，推理放在后续解释或折叠解析里。',
    '按 Understand → Predict → Experiment → Explain → Build → Review 排列，组件严格对应 allowedStageTypes。Review 至少有一块 summary。课节目标第一项逐字采用 target.objective，其余仅写独立、可观察、可练习的目标。',
    '每个 quiz、prediction 和 practice 的外层 item 必须有 objectiveIndices，按 objectives 从 0 编号。每个索引代表该题明确要求的可观察作答，整课覆盖全部目标；一项任务可以覆盖多个目标。题量由覆盖情况决定。quiz 和 prediction 另外必须有 correctOption，精确匹配本题一个 options[].id。practice 不提供此字段。',
    'Experiment 可用获准的旧预设，或依 Schema 用 configured-lab 声明图、受限输入及受控步骤。两者都不适用时，用 concept.steps 给出可逐步验证的手工推演，并在 capabilityGaps 写明缺口。图解和示例代码不会执行脚本。只写纯文本、已注册字段、允许的操作和真实可验证的效果。',
    '实际课节链接只从 linkableLessons 选取；outline 用于解读学习顺序。尚未开放的课题可以用纯文本提及。block 和活动的临时 ID 要合理且互不冲突。',
    '单块任务保持 replacement 的环节、类型及相邻语境，目标索引沿用当前课节。参考示例只用于说明结构和教学节奏，输出内容以当前目标和本任务约束为准。',
    ...(requireConfiguredLab
      ? [
          '本次整课任务要求 Experiment 至少有一个你为当前课节原创的 configured-lab，带可调整的输入及随输入联动的代码、状态和输出。覆盖 target 中要求对照的行为。自行编写完整配置，主体实验不能仅靠预设或文字推演；库存示例只参考字段与操作。',
        ]
      : []),
  ].join('\n')
  const schema = blockId ? blockOutput : fullOutput
  const user = JSON.stringify({
    promptVersion,
    target,
    outline: generationCatalog.map(
      ({ number, id, title, module, prerequisites }) => ({
        number,
        id,
        title,
        module,
        prerequisites,
      }),
    ),
    configuredExamples:
      !stage || stage === 'experiment'
        ? {
            diagram: configuredExamples.inventoryTree,
            experiment: configuredExamples.inventory,
          }
        : undefined,
    allowedStageTypes: { ...stageTypes, build: ['practice'] },
    linkableLessons: linkableLessons(target),
    technicalReferences: technicalReferences(target),
    schema: z.toJSONSchema(schema, { io: 'input', reused: 'ref' }),
    formatExample: example.items.find(
      (item) =>
        item.stage === (stage ?? 'predict') &&
        (!block || item.block.type === block.type),
    ),
    replacement:
      blockId && prior
        ? {
            blockId,
            stage,
            objectives: prior.lesson.objectives,
            priorKnowledge: prior.lesson.priorKnowledge,
            block,
            adjacent: prior.lesson.blocks.filter(
              (_, index) => Math.abs(index - blockIndex) === 1,
            ),
          }
        : undefined,
  })
  return {
    system,
    user,
    contextHash: createHash('sha256')
      .update(system)
      .update('\0')
      .update(user)
      .digest('hex'),
  }
}
