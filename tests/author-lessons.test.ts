import { spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'
import thirteen from '../content/author/lesson-13.json'
import thirteenV2 from '../content/author/lesson-13-v2.json'
import thirteenV3 from '../content/author/lesson-13-v3.json'
import fourteen from '../content/author/lesson-14.json'
import fifteen from '../content/author/lesson-15.json'
import sixteen from '../content/author/lesson-16.json'
import sixteenV2 from '../content/author/lesson-16-v2.json'
import seventeen from '../content/author/lesson-17.json'
import eighteen from '../content/author/lesson-18.json'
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
import { callStack } from '../shared/execution-examples.ts'
import { frameLine } from '../shared/simulation.ts'

function run(source: string) {
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', source],
    {
      encoding: 'utf8',
      timeout: 3000,
    },
  )
  expect(result.status, result.stderr).toBe(0)
  return result.stdout
    .trim()
    .split('\n')
    .map((line) => line.trimEnd())
}

test('lesson 18 reuses the preview trace and follows the formal outline', () => {
  const target = selectLesson('javascript', '18')
  const { lesson, objectiveCoverage, grading } = assembleOutput(
    eighteen,
    target,
    1,
    undefined,
    true,
  )
  expect(lesson.id).toBe('call-stack')
  expect(lesson.prerequisites).toEqual(['lesson-09', 'lesson-17'])
  expect(lesson.objectives[0]).toBe(target.objective)
  expect(Object.values(grading)).toEqual([
    'option-3',
    'option-3',
    'option-2',
    'option-1',
  ])
  expect(new Set(Object.values(objectiveCoverage ?? {}).flat())).toEqual(
    new Set([0, 1, 2]),
  )
  const prediction = lesson.blocks.find((block) => block.type === 'prediction')!
  const experiment = lesson.blocks.find((block) => block.type === 'experiment')!
  expect(experiment.modes).toEqual(['call-stack'])
  expect(prediction.sample.source).toBe(callStack.lines.join('\n'))
  expect(callStack.frames.map(frameLine)).toEqual([7, 5, 2, 5, 7])
  expect(
    callStack.frames.map((frame) =>
      'state' in frame && frame.state.kind === 'stack'
        ? frame.state.frames.map(({ name }) => name)
        : [],
    ),
  ).toEqual([
    ['脚本'],
    ['total(3)', '脚本'],
    ['double(3)', 'total(3)', '脚本'],
    ['total(3)', '脚本'],
    ['脚本'],
  ])
  expect(callStack.frames.map((frame) => frame.output)).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
    '7',
  ])
  expect(run(prediction.sample.source)).toEqual(['7'])
  expect(run(prediction.sample.source.replace('total(3)', 'total(0)'))).toEqual(
    ['1'],
  )
  expect(
    run(prediction.sample.source.replace('total(3)', 'total(-2)')),
  ).toEqual(['-3'])
})

test('lesson 18 practice and synchronous error keep the documented call sites', () => {
  const { lesson } = assembleOutput(
    eighteen,
    selectLesson('javascript', '18'),
    1,
  )
  const practice = lesson.blocks.find((block) => block.type === 'practice')!
  const source = practice.sample!.source
  const lines = source.split('\n')
  expect(lines[2]).toContain('console.log("charge"')
  expect(lines[6]).toContain('console.log("label"')
  expect(lines[11]).toContain('label(charge(qty) + fee)')
  expect(lines[13]).toContain('order(4)')
  expect(run(source)).toEqual(['charge 4', 'label 114', 'receipt 1140'])
  expect(run(source.replace('order(4)', 'order(0)'))).toEqual([
    'charge 0',
    'label 102',
    'receipt 1020',
  ])
  const error = lesson.blocks.find((block) => block.type === 'code')!
  const reported = run(
    `try {\n${error.sample.source}\n} catch (error) { console.log(error.stack) }`,
  )
  expect(reported[0]).toBe('RangeError: count must be non-negative')
  expect(reported[1]).toMatch(/requireCount .*:3:\d+/)
  expect(reported[2]).toMatch(/previewCount .*:7:\d+/)
  expect(reported[3]).toMatch(/:9:\d+/)
})

const target13 = selectLesson('javascript', '13')
const authorDraft = (
  content: ReturnType<typeof assembleOutput>,
  revision: number,
) =>
  draftSchema.parse({
    ...content,
    schemaVersion: 1,
    status: 'draft',
    review: 'pending',
    course: 'javascript',
    revision,
    createdAt: '2026-12-05T00:00:00Z',
    authoredBy: 'Codex',
  })
const first = authorDraft(assembleOutput(thirteen, target13, 1), 1)
const former = authorDraft(
  assembleOutput(thirteenV2, target13, 2, first, true),
  2,
)
const revised = assembleOutput(thirteenV3, target13, 3, former, true)
const draft = assembleOutput(fourteen, selectLesson('javascript', '14'), 1)
const experiment = draft.lesson.blocks.find(
  (block): block is BlockOf<'configured-lab'> =>
    block.type === 'configured-lab',
)!
const scenario = experiment.config.scenarios[0]

test('lesson 16 preserves its outline and the source-backed host comparison', () => {
  const target = selectLesson('javascript', '16')
  const first = authorDraft(
    assembleOutput(sixteen, target, 1, undefined, true),
    1,
  )
  const author = assembleOutput(sixteenV2, target, 2, first, true)
  expect(author.lesson.prerequisites).toEqual(['lesson-09'])
  expect(author.lesson.objectives[0]).toBe(target.objective)
  expect(author.grading).toEqual(first.grading)
  expect(
    author.lesson.blocks
      .filter(({ type }) => type !== 'configured-diagram')
      .map(({ id }) => id),
  ).toEqual(first.lesson.blocks.map(({ id }) => id))
  expect(
    author.lesson.blocks.find(({ type }) => type === 'coding-challenge'),
  ).toMatchObject({ version: 2, challenge: { plan: { schemaVersion: 2 } } })
  const lab = author.lesson.blocks.find(
    (block): block is BlockOf<'configured-lab'> =>
      block.type === 'configured-lab',
  )!
  expect(lab).toMatchObject({
    experimentId: 'draft-js-16-b3-r1-e',
    config: { compareObservations: true },
  })
  const node = lab.config.scenarios.find(({ id }) => id === 'node')!
  const chromeDocument = 'object'
  const nodeDocument = 'undefined'
  const expected = {
    browser: [
      '5',
      '[2,5]',
      chromeDocument,
      'undefined',
      'function',
      'function',
    ],
    node: run(node.code.join('\n')),
    quickjs: ['5', '[2,5]', 'undefined', 'undefined', 'undefined', 'undefined'],
  }
  expect(expected.node).toEqual([
    '5',
    '[2,5]',
    nodeDocument,
    'object',
    'function',
    'function',
  ])
  for (const scenario of lab.config.scenarios) {
    expect(scenario.code).toEqual(node.code)
    const frames = labFrames(lab.config, scenario, {}, [])
    const output = expected[scenario.id as keyof typeof expected]
    expect(frames[0].output).toEqual([])
    for (const [index, frame] of frames.slice(1).entries()) {
      expect(frame.line).toBe(index + 1)
      expect(frame.output.map((value) => String(JSON.parse(value)))).toEqual(
        output.slice(0, index + 1),
      )
    }
  }
})

test('lesson 17 matches its outline and real output for both configurable traces', () => {
  const target = selectLesson('javascript', '17')
  const draft = assembleOutput(seventeen, target, 1, undefined, true)
  expect(draft.lesson.prerequisites).toEqual(['scope', 'lesson-16'])
  expect(draft.lesson.objectives[0]).toBe(target.objective)
  const lab = draft.lesson.blocks.find(
    (block): block is BlockOf<'configured-lab'> =>
      block.type === 'configured-lab',
  )!
  const [calls, blocks] = lab.config.scenarios
  for (const amount of [-5, 0, 3, 5]) {
    const choices = { amount }
    for (const [scenario, commands, expected] of [
      [calls, ['direct', 'preview'], [12, 10 + 2 * amount]],
      [blocks, ['read'], [2 * amount, amount]],
    ] as const) {
      const frames = labFrames(lab.config, scenario, choices, [...commands])
      expect(frames[scenario.steps.length].output).toEqual([])
      const actual = run(labCode(lab.config, scenario, choices).join('\n'))
      expect(actual).toEqual(expected.map(String))
      expect(frames.at(-1)?.output).toEqual(actual)
    }
  }
  const prediction = draft.lesson.blocks.find(
    (block): block is BlockOf<'prediction'> => block.type === 'prediction',
  )!
  expect(prediction.sample.source).toBe(
    labCode(lab.config, calls, {}).join('\n'),
  )
  const practice = draft.lesson.blocks.find(
    (block): block is BlockOf<'practice'> => block.type === 'practice',
  )!
  const source = practice.sample!.source
  expect(run(source)).toEqual(['6', '11'])
  expect(run(source.replace('quote(3)', 'quote(0)'))).toEqual(['0', '5'])
})

test('lesson 17 keeps the lookup path and local bindings aligned with the highlighted source', () => {
  const draft = assembleOutput(
    seventeen,
    selectLesson('javascript', '17'),
    1,
    undefined,
    true,
  )
  const lab = draft.lesson.blocks.find(
    (block): block is BlockOf<'configured-lab'> =>
      block.type === 'configured-lab',
  )!
  const [calls, blocks] = lab.config.scenarios
  const callFrames = labFrames(lab.config, calls, {}, ['direct', 'preview'])
  const returns = callFrames.filter(({ line }) => line === 5)
  expect(returns.map(({ path }) => path)).toEqual([
    ['ctx-a', 'env-a', 'global', 'base'],
    ['ctx-b', 'env-b', 'global', 'base'],
  ])
  expect(returns[0].values.has('n-b')).toBe(false)
  expect(returns[1].values.get('preview-base')).toBe(100)
  expect(returns[1].values.get('n-a')).toBe(1)
  expect(returns[1].values.get('n-b')).toBe(3)
  const blockFrames = labFrames(lab.config, blocks, {}, ['read'])
  expect(
    blockFrames.slice(2).map(({ line, path, output }) => [line, path, output]),
  ).toEqual([
    [2, ['ctx-read', 'local'], []],
    [4, ['ctx-read', 'inner', 'local', 'n'], []],
    [5, ['ctx-read', 'inner', 'value'], ['6']],
    [7, ['ctx-read', 'local', 'n'], ['6', '3']],
  ])
})

test('repairs lesson 13 without replacing experiment identities or stable unaffected grading', () => {
  const experimentIds = (lesson: typeof revised.lesson) =>
    lesson.blocks.flatMap((block) =>
      'experimentId' in block ? [block.experimentId] : [],
    )
  expect(experimentIds(revised.lesson)).toEqual(experimentIds(former.lesson))
  expect(revised.grading['draft-js-13-b16-r1-q']).toBe('option-3')
  expect(revised.grading['draft-js-13-b15-r3-q']).toBe('option-1')
  expect(JSON.stringify(revised.lesson)).not.toContain('createCounter')
  const prediction = revised.lesson.blocks[2] as BlockOf<'prediction'>
  expect(run(prediction.sample.source)).toEqual(['1', '11', '2'])
  const practice = revised.lesson.blocks[13] as BlockOf<'practice'>
  const alternatives = [
    practice.sample!.source.replace('var i', 'let i'),
    practice.analysis!.sample!.source,
  ]
  expect(run(practice.sample!.source)).toEqual(['3 3 3'])
  for (const source of alternatives) {
    expect(run(source)).toEqual(['2 0 1'])
    expect(
      run(
        source.replace(
          'readers[2](), readers[0](), readers[1]()',
          'readers[1](), readers[1](), readers[0]()',
        ),
      ),
    ).toEqual(['1 1 0'])
  }
})

test('matches actual JavaScript for arbitrary subscription histories and independent state', () => {
  const calls = [
    'a-publish',
    'b-subscribe',
    'a-subscribe',
    'a-publish',
    'a-unsubscribe',
    'b-publish',
    'a-unsubscribe',
    'a-publish',
    'a-subscribe',
    'a-subscribe',
    'a-publish',
    'b-unsubscribe',
    'b-publish',
  ]
  const oracle = [
    ...scenario.code.slice(0, 22),
    ...calls.map(
      (id) =>
        scenario.code[
          scenario.commands!.find((command) => command.id === id)!.before![0]
            .line! - 1
        ],
    ),
    'console.log(a.count(), b.count())',
  ]
  const frames = labFrames(experiment.config, scenario, {}, calls)
  const final = frames.at(-1)!
  const independent = run(oracle.join('\n'))
  expect(final.output.map((line) => JSON.parse(line))).toEqual(
    independent.slice(0, -1),
  )
  expect(independent).toEqual([
    'A 收到 提醒',
    'B 收到 提醒',
    'A 收到 提醒',
    '4 2',
  ])
  expect([...final.values.entries()]).toEqual([
    ['sent-a', 4],
    ['subscribed-a', true],
    ['sent-b', 2],
    ['subscribed-b', false],
  ])
  const history = frames.flatMap((frame) =>
    frame.command ? [frame.command.result] : [],
  )
  expect(history[7]).toEqual([])
  expect(history[10]).toEqual(['"A 收到 提醒"'])
  expect(history[12]).toEqual([])
  expect(labFrames(experiment.config, scenario, {})[3].output).toEqual([])
})

test('checks guarded reads and retains outputs from before steps in completed command history', () => {
  const config = structuredClone(experiment.config)
  const mode = config.scenarios[0]
  const publish = mode.commands!.find(({ id }) => id === 'a-publish')!
  publish.before![0].actions.push({
    op: 'log',
    value: { kind: 'value', value: 'start' },
  })
  expect(configuredLab.safeParse(config).success).toBe(true)
  expect(
    labFrames(config, mode, {}, ['a-publish']).at(-1)?.command?.result,
  ).toEqual(['"start"'])
  const log = publish.step.actions[0]
  if (log.op !== 'log') throw new Error('Expected a guarded log')
  log.when = { kind: 'node', id: 'unknown' }
  expect(configuredLab.safeParse(config).success).toBe(false)
})

test('validates lesson 14 prediction, grading keys, and practice from its authored examples', () => {
  const prediction = draft.lesson.blocks[1] as BlockOf<'prediction'>
  expect(run(prediction.sample.source)).toEqual([
    'A 收到 打开',
    'B 收到 继续',
    '2 1',
  ])
  expect(draft.grading[prediction.questionId]).toBe('option-1')
  const transfer = draft.lesson.blocks[7] as BlockOf<'quiz'>
  expect(draft.grading[transfer.questionId]).toBe('option-1')
  expect(
    run(
      [
        ...scenario.code.slice(0, 22),
        'const send = a.publish',
        'a.subscribe(showA)',
        'b.subscribe(showB)',
        'a.unsubscribe()',
        'send("提醒")',
        'console.log(a.count(), b.count())',
      ].join('\n'),
    ),
  ).toEqual(['1 0'])
  const practice = draft.lesson.blocks[5] as BlockOf<'practice'>
  const solution = ['旧 A 第一条', 'B 第三条', '新 A 第四条', '3 1']
  expect(run(practice.sample!.source)).toEqual([
    solution[0],
    '旧 A 第二条',
    ...solution.slice(1),
  ])
  expect(run(practice.analysis!.sample!.source)).toEqual(solution)
})

test('checks the review lesson against strict JavaScript and both counter topologies', () => {
  const { lesson, grading } = assembleOutput(
    fifteen,
    selectLesson('javascript', '15'),
    1,
  )
  const prediction = lesson.blocks[1] as BlockOf<'prediction'>
  expect(run(prediction.sample.source)).toEqual(['2', 'ReferenceError'])
  expect(grading[prediction.questionId]).toBe('option-2')
  const repairedStartup = prediction.sample.source.replace(
    '  render(1 + 1)\n  const baseline = 10',
    '  const baseline = 10\n  const result = render(1 + 1)\n  console.log(result)',
  )
  expect(run(repairedStartup)).toEqual(['2', '12'])

  const lab = lesson.blocks[2] as BlockOf<'configured-lab'>
  const calls = [
    'a-add',
    'b-add',
    'a-reset',
    'b-snapshot',
    'b-snapshot',
    'a-reset',
    'a-snapshot',
  ]
  for (const mode of lab.config.scenarios) {
    for (const delta of [3, -1, 0]) {
      const commands = delta === -1 ? [...calls].reverse() : calls
      const program = [
        ...mode.code.slice(0, 16),
        ...commands.map((id) => {
          const command = mode.commands!.find((command) => command.id === id)!
          return mode.code[command.step.line! - 1].replace(
            '{{delta}}',
            String(delta),
          )
        }),
        'console.log(a.snapshot(), b.snapshot())',
      ]
      const frames = labFrames(lab.config, mode, { delta }, commands)
      const last = frames.at(-1)!
      const independent = run(program.join('\n'))
      expect(last.output).toEqual(independent.slice(0, -1))
      const counters =
        mode.id === 'shared' ? ['count', 'count'] : ['count-a', 'count-b']
      expect(counters.map((id) => last.values.get(id)).join(' ')).toBe(
        independent.at(-1),
      )
      expect(frames.filter((frame) => frame.command)).toHaveLength(
        commands.length,
      )
    }
  }

  const practice = lesson.blocks[4] as BlockOf<'practice'>
  const broken = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', practice.sample!.source],
    { encoding: 'utf8', timeout: 3000 },
  )
  expect(broken.status).toBe(1)
  expect(broken.stderr).toContain('Error: 5 !== 2')
  const solution = practice.analysis!.sample!.source
  expect(run(solution)).toEqual(['通过'])
  expect(
    run(
      solution.slice(0, solution.indexOf('function check')) +
        [
          'const addB = b.add',
          'function caller() {',
          '  let count = 99',
          '  console.log(addB(-2), a.snapshot(), b.snapshot(), count)',
          '}',
          'caller()',
        ].join('\n'),
    ),
  ).toEqual(['0 2 0 99'])
  expect(grading[(lesson.blocks[5] as BlockOf<'quiz'>).questionId]).toBe(
    'option-3',
  )
})
