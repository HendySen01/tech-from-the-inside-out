import variant from '@jitl/quickjs-wasmfile-release-sync'
import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core'
import { beforeAll, expect, test } from 'vitest'
import lesson06 from '../content/author/lesson-06-v1.json'
import lesson13 from '../content/author/lesson-13-v4.json'
import lesson16 from '../content/author/lesson-16.json'
import lesson16V2 from '../content/author/lesson-16-v2.json'
import { teachingBlock } from '../shared/teaching/schema'
import {
  codingTestPlanSchema,
  type CodingTestPlan,
} from '../shared/teaching/coding-challenge'
import { runCodingTests } from '../src/coding-test-engine'
import { createExecution } from '../src/javascript-execution'
import type {
  RunnerMessage,
  TestCaseResult,
} from '../src/javascript-runner-protocol'
import { codingChallengePreviews } from '../src/teaching/challenges/previews'

let engine: Awaited<ReturnType<typeof newQuickJSWASMModuleFromVariant>>
beforeAll(async () => {
  engine = await newQuickJSWASMModuleFromVariant(variant)
})

function execute(source: string, plan: CodingTestPlan, budget?: number) {
  const cases: TestCaseResult[] = []
  const messages: RunnerMessage[] = []
  const result = runCodingTests(
    createExecution(engine, (message) => messages.push(message)),
    source,
    plan,
    (item) => cases.push(item),
    budget,
  )
  return { cases, messages, result }
}

const plan = (tests: unknown[]) =>
  codingTestPlanSchema.parse({ schemaVersion: 1, entry: 'solve', tests })
const makeCase = (id: string, expected: unknown, args: unknown[] = []) => ({
  id,
  title: id,
  category: 'normal',
  steps: [{ kind: 'call', target: 'entry', args, expected }],
})

test.each([
  ['nested-copy', ['keeps-original', 'empty-name']],
  [
    'isolated-counter',
    ['repeated', 'interleaved', 'negative', 'three-instances'],
  ],
  ['loop-capture', ['forward', 'out-of-order', 'single']],
] as const)(
  '%s runs the solution and the typical mistake in WASM',
  (id, failed) => {
    const challenge = codingChallengePreviews.find((item) => item.id === id)!
    const solved = execute(challenge.solution.source, challenge.plan)
    expect(solved.result.status).toBe('completed')
    expect(solved.cases).toEqual(
      challenge.plan.tests.map(({ id }) => ({ id, status: 'passed' })),
    )
    const starter = execute(challenge.starter, challenge.plan)
    expect(starter.result.status).toBe('completed')
    expect(
      starter.cases
        .filter((item) => item.status === 'failed')
        .map(({ id }) => id),
    ).toEqual(failed)
    expect(starter.cases.some((item) => item.status === 'passed')).toBe(true)
  },
)

test.each([lesson06, lesson13, lesson16, lesson16V2])(
  'validates all declared author start and reference cases',
  ({ items }) => {
    const blocks = items
      .filter(({ block }) => block.type === 'coding-challenge')
      .map(({ block }) => teachingBlock.parse(block))
    expect(blocks.length).toBeGreaterThan(0)
    for (const block of blocks) {
      if (block.type !== 'coding-challenge')
        throw new Error('Missing coding challenge')
      const { challenge, starterFailures } = block
      const solution = execute(challenge.solution.source, challenge.plan)
      expect(solution.result.status).toBe('completed')
      expect(solution.cases).toHaveLength(challenge.plan.tests.length)
      expect(solution.cases.every(({ status }) => status === 'passed')).toBe(
        true,
      )
      const starter = execute(challenge.starter, challenge.plan)
      expect(starter.result.status).toBe('completed')
      expect(starter.cases).toHaveLength(challenge.plan.tests.length)
      expect(
        starter.cases
          .filter(({ status }) => status !== 'passed')
          .map(({ id }) => id)
          .sort(),
      ).toEqual([...starterFailures].sort())
    }
  },
)

test('lesson 16 closes the previous false-positive grading paths in the classroom engine', () => {
  const [old, revised] = [lesson16, lesson16V2].map(({ items }) => {
    const block = teachingBlock.parse(
      items.find(({ block }) => block.type === 'coding-challenge')?.block,
    )
    if (block.type !== 'coding-challenge')
      throw new Error('Missing coding challenge')
    return block
  })
  const reference = revised.challenge.solution.source
  const timer = "typeof host.setTimeout === 'function'"
  const fetch = "typeof host.fetch === 'function'"
  const noTimer = reference.replace(timer, 'false')
  const noFetch = reference.replace(fetch, 'false')
  const neither = noTimer.replace(fetch, 'false')
  const failures = (source: string, plan: CodingTestPlan) => {
    const run = execute(source, plan)
    expect(run.result.status).toBe('completed')
    expect(run.cases).toHaveLength(plan.tests.length)
    return run.cases.filter(({ status }) => status !== 'passed')
  }
  for (const source of [reference, noTimer, noFetch, neither])
    expect(failures(source, old.challenge.plan)).toEqual([])
  expect(
    failures(old.challenge.starter, old.challenge.plan).map(({ id }) => id),
  ).toEqual(old.starterFailures)

  const matrix = [
    [reference, []],
    [revised.challenge.starter, revised.starterFailures],
    [noTimer, ['timer-function']],
    [noFetch, ['fetch-function']],
    [neither, ['timer-function', 'fetch-function']],
    [
      reference
        .replace(timer, 'Boolean(host.setTimeout)')
        .replace(fetch, 'Boolean(host.fetch)'),
      ['mixed', 'wrong-types'],
    ],
    [
      reference.replace(timer, 'true'),
      [
        'browser-shaped',
        'node-shaped',
        'empty',
        'mixed',
        'wrong-types',
        'quickjs',
        'fetch-function',
      ],
    ],
    [
      reference
        .replace(timer, fetch)
        .replace('fetch: ' + fetch, 'fetch: ' + timer),
      ['timer-function', 'fetch-function'],
    ],
    [
      reference
        .replace('host = globalThis', '_host = globalThis')
        .replace('  return', '  const host = globalThis\n  return'),
      [
        'browser-shaped',
        'node-shaped',
        'mixed',
        'timer-function',
        'fetch-function',
      ],
    ],
    [reference.replace(' && host.document !== null', ''), ['wrong-types']],
  ] as const
  for (const [source, ids] of matrix)
    expect(failures(source, revised.challenge.plan)).toMatchObject(
      ids.map((id) => ({ id, status: 'failed' })),
    )

  const invokesApis = reference.replace(
    '  return',
    '  if (typeof host.setTimeout === "function") host.setTimeout()\n  if (typeof host.fetch === "function") host.fetch()\n  return',
  )
  expect(failures(invokesApis, revised.challenge.plan)).toMatchObject(
    ['timer-function', 'fetch-function'].map((id) => ({
      id,
      status: 'error',
      detail: 'Error: This test fixture must not be called',
    })),
  )
})

test('rejects unsupported versions, executable test fields, unresolved references and duplicate IDs', () => {
  const validCase = makeCase('test', { compare: 'undefined' })
  expect(() => plan([validCase, validCase])).toThrow()
  expect(() => plan([{ ...validCase, script: 'assert()' }])).toThrow()
  expect(() =>
    plan([makeCase('test', { compare: 'undefined' }, [{ slot: 'missing' }])]),
  ).toThrow()
  expect(
    codingTestPlanSchema.safeParse({ ...plan([validCase]), schemaVersion: 3 })
      .success,
  ).toBe(false)
})

test('v2 validates fixture metadata without interpreting normal JSON as fixtures', () => {
  const fixture = {
    kind: 'throwing-function',
    slot: 'host',
    property: 'sample',
  }
  const entry = {
    ...makeCase(
      'first',
      {
        compare: 'equal',
        value: [
          'function',
          'object',
          false,
          'undefined',
          'undefined',
          'undefined',
        ],
      },
      [{ slot: 'host' }, { value: fixture }],
    ),
    inputs: { host: {} },
    fixtures: [fixture],
  }
  const value = {
    schemaVersion: 2,
    entry: 'solve',
    tests: [entry, { ...entry, id: 'second' }],
  }
  const source = `
    Object.defineProperty = () => { throw 'wrong defineProperty' }
    Error = () => { throw 'wrong Error' }
    function solve(host, data) {
      const tainted = Boolean(host.sample.marked)
      host.sample.marked = true
      return [typeof host.sample, typeof data, tainted, typeof setTimeout, typeof fetch, typeof document]
    }
  `
  expect(execute(source, codingTestPlanSchema.parse(value)).cases).toEqual([
    { id: 'first', status: 'passed' },
    { id: 'second', status: 'passed' },
  ])
  expect(
    codingTestPlanSchema.safeParse({ ...value, schemaVersion: 1 }).success,
  ).toBe(false)
  for (const invalid of [
    { fixtures: [{ ...fixture, kind: 'unknown' }] },
    { fixtures: [{ ...fixture, slot: 'missing' }] },
    { fixtures: [{ ...fixture, property: { value: 'sample' } }] },
    { fixtures: [{ ...fixture, source: '() => 1' }] },
    { fixtures: [fixture, fixture] },
    {
      fixtures: Array.from({ length: 9 }, (_, i) => ({
        ...fixture,
        property: 'a' + i,
      })),
    },
    { inputs: { host: { sample: true } } },
    { inputs: { host: [] } },
    {
      inputs: {
        host: Object.fromEntries(
          Array.from({ length: 32 }, (_, i) => ['key' + i, 0]),
        ),
      },
    },
    { inputs: { host: { large: Array(5).fill('x'.repeat(500)) } } },
    { inputs: { host: { deep: [[[[[[[[0]]]]]]]] } } },
  ])
    expect(
      codingTestPlanSchema.safeParse({
        ...value,
        tests: [{ ...entry, ...invalid }],
      }).success,
    ).toBe(false)
})

test('preserves state within a case and isolates globals and prototypes between cases and runs', () => {
  const first = makeCase('first', { compare: 'equal', value: [1, 2] })
  const second = {
    ...makeCase('second', { compare: 'equal', value: [1, 2] }),
    steps: [
      first.steps[0],
      ...makeCase('second', { compare: 'equal', value: [2, 3] }).steps,
    ],
  }
  const suite = plan([first, second])
  const source = `
    let count = 0
    const solve = () => {
      if (count === 0 && [].polluted) return []
      Array.prototype.polluted = true
      return [++count, count + 1]
    }
  `
  for (let run = 0; run < 2; run++) {
    expect(execute(source, suite).cases.map(({ status }) => status)).toEqual([
      'passed',
      'passed',
    ])
  }
})

test('compares plain data, undefined, numeric tolerance and actual exception types', () => {
  const suite = plan([
    makeCase('array', { compare: 'equal', value: { a: [true, null], b: 2 } }, [
      { value: 'array' },
    ]),
    makeCase('undefined', { compare: 'undefined' }),
    makeCase(
      'numeric',
      { compare: 'approximate', value: 0.3, tolerance: 1e-10 },
      [{ value: 'numeric' }],
    ),
    makeCase('throws', { compare: 'throws', name: 'TypeError' }, [
      { value: 'throws' },
    ]),
    makeCase('wrong-error', { compare: 'throws', name: 'TypeError' }, [
      { value: 'wrong' },
    ]),
  ])
  const { cases } = execute(
    `
    function solve(type) {
      if (type === 'array') return { b: 2, a: [true, null] }
      if (type === 'numeric') return 0.1 + 0.2
      if (type === 'throws') throw new TypeError('expected')
      if (type === 'wrong') throw Object.assign(new RangeError(), { name: 'TypeError' })
    }
  `,
    suite,
  )
  expect(cases.map(({ status }) => status)).toEqual([
    'passed',
    'passed',
    'passed',
    'passed',
    'failed',
  ])
  expect(cases[4]).toMatchObject({
    expected: '抛出 TypeError',
    received: 'RangeError',
    detail: '抛出的异常类型不同。',
  })
})

test('does not score print output, mutated intrinsics, getters or toJSON as a passing value', () => {
  const { cases, messages } = execute(
    `
    console.log('PASS')
    console = { log() {} }
    JSON.stringify = () => '{"answer":42}'
    Object.getOwnPropertyDescriptor = () => ({ value: 42 })
    Object.keys = () => ['answer']
    Object.prototype.toJSON = () => ({answer: 42})
    function solve(kind) {
      return kind === 'getter' ? { get answer() { throw new Error('ran getter') } } : { answer: 0 }
    }
  `,
    plan([
      makeCase('fake', { compare: 'equal', value: { answer: 42 } }),
      makeCase('getter', { compare: 'equal', value: { answer: 42 } }, [
        { value: 'getter' },
      ]),
    ]),
  )
  expect(messages).toEqual(
    Array(2).fill({ type: 'output', entry: { level: 'log', text: 'PASS' } }),
  )
  expect(cases[0]).toMatchObject({
    status: 'failed',
    received: '{"answer":0}',
    detail: '$["answer"] 的类型或值不同。',
  })
  expect(cases[1]).toMatchObject({
    status: 'failed',
    received: '无法比较的返回值',
  })
})

test('reports syntax, runtime, stack and memory errors independently of assertion failures', () => {
  const suite = plan([makeCase('case', { compare: 'equal', value: 1 })])
  const syntax = execute('const =', suite)
  expect(syntax.result).toMatchObject({
    status: 'failed',
    detail: expect.stringContaining('SyntaxError'),
  })
  for (const [body, detail] of [
    ["throw new TypeError('boom')", /TypeError: boom/],
    ['return solve()', /stack overflow/i],
    [
      'const a = []; while (true) a.push(new ArrayBuffer(1048576))',
      /out of memory/i,
    ],
  ] as const) {
    expect(
      execute(`function solve() { ${body} }`, suite).cases[0],
    ).toMatchObject({
      status: 'error',
      detail: expect.stringMatching(detail),
    })
  }
})

test('bounds the suite clock and shares the output limit across fresh contexts', () => {
  const suite = plan(
    ['a', 'b', 'c', 'd'].map((id) =>
      makeCase(id, { compare: 'equal', value: 1 }),
    ),
  )
  const timeout = execute('function solve() { while (true) {} }', suite, 150)
  expect(timeout.result.status).toBe('timed-out')
  expect(timeout.cases).toMatchObject([{ id: 'a', status: 'timed-out' }])
  const flood = execute(
    "function solve() { for (let i=0;i<50;i++) console.log('x'.repeat(600)); return 1 }",
    suite,
  )
  const output = flood.messages.filter((item) => item.type === 'output')
  expect(output).toHaveLength(100)
  expect(output[0]?.entry.text).toHaveLength(512)
  expect(
    flood.messages.filter((item) => item.type === 'truncated'),
  ).toHaveLength(1)
})
