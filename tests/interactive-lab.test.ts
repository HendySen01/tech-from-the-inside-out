import { spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'
import original from '../content/author/lesson-13.json'
import revision from '../content/author/lesson-13-v2.json'
import { selectLesson } from '../server/course-generation/catalog.ts'
import {
  assembleOutput,
  draftSchema,
} from '../server/course-generation/protocol.ts'
import {
  configuredLab,
  labCode,
  labFrames,
} from '../shared/teaching/configured-lab.ts'
import type { BlockOf } from '../shared/teaching/schema.ts'
import {
  restoreExploration,
  startExploration,
} from '../src/teaching/lab-exploration.ts'

const target = selectLesson('javascript', '13')
const first = draftSchema.parse({
  ...assembleOutput(original, target, 1),
  schemaVersion: 1,
  status: 'draft',
  review: 'pending',
  course: 'javascript',
  revision: 1,
  createdAt: '2026-12-03T00:00:00Z',
  authoredBy: 'Codex',
})
const second = assembleOutput(revision, target, 2, first, true)
const [counter, comparison, loop] = second.lesson.blocks.filter(
  (block): block is BlockOf<'configured-lab'> =>
    block.type === 'configured-lab',
)

function oracle(
  lab: typeof counter.config,
  scenarioId: string,
  choices: Record<string, number>,
  order: string[],
) {
  const scenario = lab.scenarios.find(({ id }) => id === scenarioId)!
  const lines = labCode(lab, scenario, choices)
  const callLines = new Map(
    scenario.commands!.map(({ id, step }) => [id, step.line! - 1]),
  )
  const source = [
    ...lines.slice(0, Math.min(...callLines.values())),
    ...order.map((id) => lines[callLines.get(id)!]),
  ]
  const actual = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', source.join('\n')],
    {
      encoding: 'utf8',
      timeout: 3000,
    },
  )
  expect(actual.status, actual.stderr).toBe(0)
  const frames = labFrames(lab, scenario, choices, order)
  const final = frames.at(-1)!
  expect(final.output).toEqual(actual.stdout.trim().split('\n'))
  return { final, frames }
}

test('preserves the original activity identities and private grading', () => {
  const stable = (block: (typeof second.lesson.blocks)[number]) =>
    ('questionId' in block && block.questionId) ||
    ('practiceId' in block && block.practiceId) ||
    ('experimentId' in block && block.experimentId)
  expect(
    first.lesson.blocks
      .map(stable)
      .filter(Boolean)
      .every((id) => second.lesson.blocks.map(stable).includes(id)),
  ).toBe(true)
  expect(second.grading).toEqual(first.grading)
})

test('matches JavaScript for arbitrary call orders, changed inputs and both kinds of sharing', () => {
  const normal = oracle(counter.config, 'independent', {}, ['a', 'b', 'a'])
  expect(normal.final.output).toEqual(['1', '11', '2'])
  expect(normal.frames[0].visible?.size).toBe(0)
  expect(normal.final.visible?.size).toBe(8)
  expect(normal.final.path).toEqual(['a', 'fn-a', 'env-a', 'count-a'])
  const altered = oracle(
    counter.config,
    'independent',
    { 'start-a': -4, 'start-b': 20 },
    ['b', 'b', 'a', 'b'],
  )
  expect(altered.final.output).toEqual(['21', '22', '-3', '23'])
  const shared = oracle(comparison.config, 'alias', {}, ['a', 'b', 'a'])
  expect(shared.final.output).toEqual(['1', '2', '3'])
  const pair = oracle(comparison.config, 'shared-environment', {}, [
    'b',
    'a',
    'b',
  ])
  expect(pair.final.output).toEqual(['1', '2', '3'])
  expect(pair.final.path).toEqual(['b', 'fn-b', 'env-a', 'count-a'])
})

test('matches JavaScript loop captures and leaves the correct binding visible', () => {
  const order = ['reader-2', 'reader-0', 'reader-1', 'reader-2']
  const shared = oracle(loop.config, 'var', {}, order)
  const separate = oracle(loop.config, 'let', {}, order)
  expect(shared.final.output).toEqual(['3', '3', '3', '3'])
  expect(separate.final.output).toEqual(['2', '0', '1', '2'])
  expect(shared.final.path).toEqual(['reader-2', 'loop-0', 'index-0'])
  expect(separate.final.path).toEqual(['reader-2', 'loop-2', 'index-2'])
})

test('restores partial calls via replay and rejects broken graph paths or stored commands', () => {
  const config = counter.config
  const start = startExploration(config)
  const saved = {
    ...start,
    cursor: start.cursor + 1,
    commands: ['a'],
    stepping: true,
  }
  const restored = restoreExploration(config, JSON.stringify(saved))
  expect(restored).toEqual(saved)
  expect(
    labFrames(config, config.scenarios[0], {}, saved.commands)[saved.cursor]
      .output,
  ).toEqual([])
  expect(
    restoreExploration(
      config,
      JSON.stringify({ ...saved, commands: ['unknown'] }),
    ),
  ).toBeUndefined()
  expect(
    restoreExploration(
      config,
      JSON.stringify({ ...saved, choices: { 'start-a': 1000 } }),
    ),
  ).toBeUndefined()
  const broken = structuredClone(config)
  broken.scenarios[0].commands![0].step.path = ['a', 'env-b']
  expect(configuredLab.safeParse(broken).success).toBe(false)
})
