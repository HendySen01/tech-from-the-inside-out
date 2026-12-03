import { readFileSync } from 'node:fs'
import { expect, test, vi } from 'vitest'
import { selectLesson } from '../server/course-generation/catalog.ts'
import { checkpointPreview } from '../server/course-generation/checkpoint-preview.ts'
import {
  generateModular,
  type Checkpoint,
} from '../server/course-generation/modular.ts'
import {
  editCheckpointBody,
  modularPrompt,
  streamingModularVersion,
  validateUnit,
} from '../server/course-generation/modular-protocol.ts'
import type { GenerationPersistence } from '../server/course-generation/persistence.ts'
import { responsesOutputSchema } from '../server/course-generation/responses-schema.ts'
import { productionStatus } from '../server/course-generation/studio-history.ts'
import { traceLab } from '../server/course-generation/trace-lab.ts'
import { validationFailure } from '../server/course-generation/validation-diagnostic.ts'
import { labFrames } from '../shared/teaching/configured-lab.ts'

const target = selectLesson('javascript', '12')
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')
const plan = {
  additionalObjectives: [],
  priorKnowledge: ['词法作用域'],
  scenario: '比较声明执行前后',
  durationMinutes: 30,
}

test('replays the real four-scenario response and verifies a corrected TDZ trace', () => {
  const raw = fixture('deepseek-lesson-12-lab.txt')
  const parsed = traceLab.parse(JSON.parse(raw))
  const oldBound = traceLab.shape.scenarios.max(3).safeParse(parsed.scenarios)
  expect(oldBound.success).toBe(false)
  if (!oldBound.success)
    expect(validationFailure(oldBound.error).diagnostic).toContain('超过上限 3')
  expect(
    validateUnit(raw, 'lab', target, plan, true, true, true).lab,
  ).toBeDefined()
  const { outputSchema } = modularPrompt(target, 'lab', plan, true, [], true)
  expect(outputSchema).toMatchObject({
    properties: { scenarios: { maxItems: 4 } },
  })
  expect(
    JSON.stringify(responsesOutputSchema(false, outputSchema)),
  ).not.toContain('maxItems')
  expect(
    traceLab.safeParse({
      ...parsed,
      scenarios: [
        ...parsed.scenarios,
        { ...parsed.scenarios[0], label: '额外方案' },
      ],
    }).success,
  ).toBe(false)

  const lab = validateUnit(
    fixture('lesson-12-lab-corrected.json'),
    'lab',
    target,
    plan,
    true,
    true,
    true,
  ).lab
  if (!lab) throw new Error('Missing lab fixture')
  const checkpoint = makeCheckpoint({ plan, lab })
  const block = checkpointPreview(checkpoint, target)?.lesson?.blocks[0]
  if (block?.type !== 'configured-lab') throw new Error('Missing trace fixture')
  expect(
    block.config.scenarios.map(
      (scenario) => labFrames(block.config, scenario, {}).at(-1)?.output,
    ),
  ).toEqual([
    ['"before"', '"undefined"', 'undefined', '1'],
    ['"ReferenceError"', '2'],
    ['"ReferenceError"', '3'],
    ['"before"', '"function"', '3', '3'],
  ])
  expect(block.config.scenarios[1].steps.map(({ line }) => line)).toEqual([
    2, 4, 6, 7,
  ])
})

function makeCheckpoint(parts: Checkpoint['parts']): Checkpoint {
  return {
    id: 'a188b2b8-026c-4697-b633-a27f69fd8685',
    createdAt: '2026-12-03T00:00:00.000Z',
    lesson: target.id,
    baseRevision: 0,
    compact: false,
    provider: 'deepseek',
    parts,
    receipts: {},
  }
}

test('previews completed phases, keeps original body during edits and assembles without a provider', async () => {
  const checkpoint = makeCheckpoint({ plan })
  expect(checkpointPreview(checkpoint, target)).toMatchObject({
    plan,
    objectives: [target.objective],
    lesson: undefined,
  })
  Object.assign(
    checkpoint.parts,
    validateUnit(
      [
        '# Understand',
        '## 观察绑定',
        '',
        '先预测，再检查。',
        '',
        '```javascript',
        'console.log(a);',
        'var a = 1;',
        '```',
        '',
        '# Explain',
        '## 对比状态',
        '',
        '声明执行前先观察绑定。',
        '',
        '# Review',
        '## 回顾',
        '- 核对初始化时机。',
      ].join('\n'),
      'body',
      target,
      plan,
      true,
      true,
      true,
    ),
  )
  const bodyPreview = checkpointPreview(checkpoint, target)!
  const code = bodyPreview.lesson?.blocks.find((block) => block.type === 'code')
  if (!code) throw new Error('Missing code fixture')
  const body = structuredClone(checkpoint.parts.body!)
  checkpoint.bodyEdit = editCheckpointBody(
    body,
    code.id,
    JSON.stringify({
      item: {
        block: {
          ...code,
          sample: { language: 'javascript', source: 'var a = 2;' },
        },
      },
    }),
    target,
    plan,
  )
  expect(checkpoint.parts.body).toEqual(body)
  const edited = checkpointPreview(checkpoint, target)?.lesson?.blocks.find(
    ({ id }) => id === code.id,
  )
  expect(edited).toMatchObject({ sample: { source: 'var a = 2;' } })
  Object.assign(
    checkpoint.parts,
    validateUnit(
      fixture('lesson-12-lab-corrected.json'),
      'lab',
      target,
      plan,
      true,
      true,
      true,
    ),
  )
  expect(
    checkpointPreview(checkpoint, target)?.lesson?.blocks.map(
      ({ type }) => type,
    ),
  ).toContain('configured-lab')
  const sample = JSON.parse(
    modularPrompt(target, 'assessment', plan, true, [], true).prompt.user,
  ).assessmentExample
  Object.assign(
    checkpoint.parts,
    validateUnit(
      JSON.stringify(sample),
      'assessment',
      target,
      plan,
      true,
      true,
      true,
    ),
  )
  const complete = checkpointPreview(checkpoint, target)!
  expect(complete.lesson?.blocks.map(({ type }) => type)).toEqual(
    expect.arrayContaining(['prediction', 'practice', 'quiz']),
  )
  expect(complete.grading['part-assessment-1']).toBe('option-1')
  checkpoint.receipts.assessment = {
    provider: 'deepseek',
    model: 'fixture',
    promptVersion: streamingModularVersion,
    contextHash: '0'.repeat(64),
    targetBlock: null,
    jobId: 'a5288890-bd72-4d6e-8b17-fffeb0b11ea9',
    attempts: [],
  }
  const persistence: GenerationPersistence = {
    latest: vi.fn(async () => undefined),
    loadCheckpoint: vi.fn(async () => checkpoint),
    save: vi.fn(async () => {}),
    saveCheckpoint: vi.fn(async () => {}),
    saveJob: vi.fn(async () => {}),
  }
  const provider = vi.fn(() => {
    throw new Error('Unexpected model request')
  })
  const result = await generateModular({
    root: '',
    target,
    runId: checkpoint.id,
    signal: new AbortController().signal,
    limits: { timeout: 1000, maxTokens: 2000, retries: 0 },
    provider,
    persistence,
    assembleOnly: true,
  })
  expect(provider).not.toHaveBeenCalled()
  expect(result.draft).toMatchObject({
    revision: 1,
    review: 'pending',
    origin: 'author-edit',
  })
  expect(result.draft?.lesson.blocks).toContainEqual(
    expect.objectContaining({
      type: 'code',
      sample: { language: 'javascript', source: 'var a = 2;' },
    }),
  )
  expect(checkpoint.parts.body).toEqual(body)
})

test('distinguishes interrupted runs, checkpoint progress and complete versions', () => {
  const progress = { complete: false, hasParts: true, assemblyFailed: false }
  expect(productionStatus(undefined, progress, 'running', true, false)).toBe(
    '制作中',
  )
  expect(productionStatus(undefined, progress, 'running', false, false)).toBe(
    '生成失败',
  )
  expect(productionStatus(undefined, progress, 'failed', false, false)).toBe(
    '生成失败',
  )
  expect(
    productionStatus(
      undefined,
      { ...progress, complete: true },
      'succeeded',
      false,
      false,
    ),
  ).toBe('待组装')
  for (const [phase, label] of [
    ['draft', '待审核'],
    ['pending_review', '待审核'],
    ['reviewed', '已审核'],
    ['published', '已发布'],
  ] as const)
    expect(productionStatus(phase, undefined, undefined, false, false)).toBe(
      label,
    )
})
