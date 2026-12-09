import { expect, test } from 'vitest'
import six from '../content/author/lesson-06-v1.json'
import thirteenV4 from '../content/author/lesson-13-v4.json'
import thirteenV3 from '../content/author/lesson-13-v3.json'
import { selectLesson } from '../server/course-generation/catalog.ts'
import {
  applyBlockEdits,
  assembleOutput,
  draftSchema,
} from '../server/course-generation/protocol.ts'
import {
  codingLearningChange,
  learningKey,
  learningWrite,
} from '../shared/learning'
import { validateCourse } from '../shared/teaching/schema'
import { withOfficialReleases } from '../shared/teaching/releases'
import { javascriptContent } from '../src/teaching/content/javascript'

test('author blocks retain previous IDs and grades, and resolve through the formal course schema', () => {
  const target = selectLesson('javascript', '13')
  const previous = draftSchema.parse({
    ...assembleOutput(thirteenV3, target, 3),
    course: 'javascript',
    schemaVersion: 1,
    authoredBy: 'Codex',
    revision: 3,
    status: 'draft',
    review: 'pending',
    createdAt: '2026-12-09T00:00:00Z',
  })
  const integrated = assembleOutput(thirteenV4, target, 4, previous, true)
  expect(integrated.grading).toEqual(previous.grading)
  expect(
    integrated.lesson.blocks.filter(({ type }) => type !== 'coding-challenge'),
  ).toEqual(previous.lesson.blocks)
  const challenge = integrated.lesson.blocks.find(
    ({ type }) => type === 'coding-challenge',
  )!
  expect(challenge).toMatchObject({ id: 'draft-js-13-b19', version: 4 })
  const lesson06 = assembleOutput(
    six,
    selectLesson('javascript', '06'),
    1,
    undefined,
    true,
  ).lesson
  expect(
    validateCourse(
      withOfficialReleases(javascriptContent, [
        { lesson: lesson06, version: 1 },
      ]),
    ).ok,
  ).toBe(true)

  const draft = draftSchema.parse({ ...previous, ...integrated, revision: 4 })
  const item = structuredClone(
    thirteenV4.items.find(({ block }) => block.type === 'coding-challenge')!,
  )
  if (!('challenge' in item.block) || !item.block.challenge)
    throw new Error('Missing fixture challenge')
  item.block.challenge.task += ' 可以用负数测试。'
  const edited = applyBlockEdits(
    [
      {
        blockId: challenge.id,
        text: JSON.stringify({ schemaVersion: 1, capabilityGaps: [], item }),
      },
    ],
    target,
    draft,
  )
  expect(
    edited.lesson.blocks.find(({ id }) => id === challenge.id),
  ).toMatchObject({ id: challenge.id, version: 5 })
  expect(edited.grading).toEqual(previous.grading)
})

test('learning progress keys distinguish editions, blocks and exercise versions and bound untrusted results', () => {
  const draft = codingLearningChange.parse({
    kind: 'coding-challenge',
    lesson: 'lesson-13',
    block: 'draft-js-13-b19',
    version: 4,
    edition: { kind: 'draft', revision: 4 },
    progress: { source: '// exercise', summary: { passed: 2, total: 5 } },
  })
  const release = {
    ...draft,
    edition: { kind: 'release', revision: 4 } as const,
  }
  expect(
    new Set([
      learningKey(draft),
      learningKey(release),
      learningKey({ ...draft, version: 3 }),
      learningKey({ ...draft, block: 'draft-js-13-b20' }),
      learningKey({ ...draft, edition: { kind: 'draft', revision: 5 } }),
    ]).size,
  ).toBe(5)
  expect(
    learningWrite.safeParse({
      action: 'import',
      course: 'javascript',
      version: 1,
      changes: [release],
    }).success,
  ).toBe(true)
  for (const summary of [
    { passed: 6, total: 5 },
    { passed: 0, total: 17 },
    { passed: 2, total: 5, score: 100 },
  ])
    expect(
      codingLearningChange.safeParse({
        ...draft,
        progress: { ...draft.progress, summary },
      }).success,
    ).toBe(false)
})
