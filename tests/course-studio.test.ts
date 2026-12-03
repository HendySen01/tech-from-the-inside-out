import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { selectLesson } from '../server/course-generation/catalog.ts'
import { generateDraft } from '../server/course-generation/generate.ts'
import { lessonNineParts } from '../server/course-generation/lesson-nine-mock.ts'
import { mockProvider } from '../server/course-generation/mock.ts'
import {
  generateModular,
  loadCheckpoint,
} from '../server/course-generation/modular.ts'
import {
  modularPrompt,
  validateUnit,
} from '../server/course-generation/modular-protocol.ts'
import { deepSeekProvider } from '../server/course-generation/provider.ts'
import { draftStore } from '../server/course-generation/store.ts'
import {
  studioJobs,
  studioRaw,
  studioRuns,
} from '../server/course-generation/studio-history.ts'
import { performStudioAction } from '../server/course-generation/studio-actions.ts'
import { createStudioEndpoint } from '../server/course-generation/studio-http.ts'

const target = selectLesson('javascript', '09')
const limits = { timeout: 1000, maxTokens: 4000, retries: 0 }
const signal = new AbortController().signal
const root = () => mkdtempSync(join(tmpdir(), 'course-studio-'))
const settings = {
  provider: 'mock',
  model: 'deepseek-v4-pro',
  thinking: 'high',
  output: 'responses-json-schema',
  ...limits,
} as const
const options = { allowPaid: false, signal }

test('resumes a saved plan with Pro Responses text and preserves the exact split Markdown', async () => {
  const directory = root()
  const common = { root: directory, target, limits, signal }
  const { checkpoint } = await generateModular({
    ...common,
    only: 'plan',
    provider: () => mockProvider(target, undefined, undefined, 'plan'),
  })
  const markdown = [
    '# Understand',
    '## 调用之后会看到什么',
    '',
    '观察 `show(2 + 3)`，先预测屏幕和变量的变化。',
    '',
    '```javascript',
    'function show(a) { console.log("a:", a) }',
    'const value = show(2 + 3)',
    '```',
    '',
    '# Explain',
    '## 跟踪表达式',
    '',
    '先求值，再把结果绑定给形参。',
    '',
    '# Review',
    '## 回顾调用',
    '- 调用才运行函数体。',
  ].join('\r\n')
  const fakeFetch = vi.fn(
    async (_url: string | URL | Request, init?: RequestInit) => {
      expect(JSON.parse(String(init?.body))).toMatchObject({
        model: 'deepseek-v4-pro',
        reasoning: { effort: 'high' },
        text: { format: { type: 'text' } },
        max_output_tokens: 4000,
      })
      return Response.json({
        model: 'deepseek-v4-pro',
        status: 'completed',
        usage: {
          input_tokens: 80,
          output_tokens: 500,
          output_tokens_details: { reasoning_tokens: 250 },
        },
        output: [
          { type: 'reasoning' },
          {
            type: 'message',
            role: 'assistant',
            content: [markdown.slice(0, 21), markdown.slice(21)].map(
              (text) => ({ type: 'output_text', text }),
            ),
          },
        ],
      })
    },
  )
  const provider = deepSeekProvider(
    {
      DEEPSEEK_API_KEY: 'sk-fixture-key-only-for-tests',
      DEEPSEEK_MODEL: 'deepseek-v4-pro',
      DEEPSEEK_THINKING: 'high',
      DEEPSEEK_OUTPUT_MODE: 'responses-json-schema',
    },
    fakeFetch,
  )
  const result = await generateModular({
    ...common,
    hybrid: true,
    runId: checkpoint.id,
    only: 'body',
    provider: () => provider,
  })
  expect(fakeFetch).toHaveBeenCalledTimes(1)
  expect(result.checkpoint.receipts.plan).toEqual(checkpoint.receipts.plan)
  expect(
    result.checkpoint.parts.body?.opening.map(({ block }) => block.type),
  ).toEqual(['explanation', 'code'])
  const job = studioJobs(directory, target.id).find(
    ({ unit }) => unit === 'body',
  )!
  expect(job.requestOptions).toMatchObject({
    text: { format: { type: 'text' } },
  })
  expect(job.attempts[0].usage?.reasoning).toBe(250)
  expect(studioRaw(directory, target.id, job.jobId, 0, 'raw')).toBe(markdown)
  const continuation = (unit: Parameters<typeof mockProvider>[3]) => {
    if (unit === 'lab') return mockProvider(target, undefined, undefined, unit)
    const question = {
      title: '跟踪调用',
      question: '结果是什么？',
      options: ['5', '3'],
      correctOptionIndex: 0,
      correctFeedback: '先求值。',
      hint: '顺着调用查看。',
      analysis: { label: '解析', body: '表达式先求值。' },
      objectiveIndices: [0],
    }
    return mockProvider(
      target,
      undefined,
      undefined,
      unit,
      JSON.stringify({
        prediction: [
          { ...question, source: 'function id(a) { return a }\nid(2 + 3)' },
        ],
        practice: [
          {
            title: '修改实参',
            prompt: '替换数字并写出预期值。',
            responseLabel: '记录结果',
            source: 'function id(a) { return a }\nid(2 + 3)',
            analysis: question.analysis,
            objectiveIndices: [1, 2],
          },
        ],
        review: [{ ...question, objectiveIndices: [0] }],
      }),
    )
  }
  const assembled = await generateModular({
    ...common,
    hybrid: true,
    runId: checkpoint.id,
    provider: continuation,
  })
  expect(assembled.draft?.lesson.blocks.map(({ type }) => type)).toEqual([
    'explanation',
    'code',
    'prediction',
    'configured-lab',
    'explanation',
    'practice',
    'summary',
    'quiz',
  ])
  for (const malformed of [
    markdown.replace('## 回顾调用', '### 回顾调用'),
    markdown.replace('先求值，再把结果绑定给形参。', '<script>no</script>'),
    markdown.replace('\r\n```\r\n', '\r\n'),
    '{"opening":[["文本"}]]}',
  ]) {
    expect(() =>
      validateUnit(malformed, 'body', target, checkpoint.parts.plan, true),
    ).toThrow()
  }
})

test('keeps validated stages after a failed lab and only repeats the failed or selected work', async () => {
  const directory = root()
  const provider = vi.fn((unit: Parameters<typeof mockProvider>[3]) =>
    mockProvider(
      target,
      undefined,
      undefined,
      unit,
      unit === 'lab' ? '{"items":[,]}' : undefined,
    ),
  )
  const request = { root: directory, target, limits, signal, provider }
  await expect(generateModular(request)).rejects.toThrow('invalid-output')
  const [run] = studioRuns(directory, target.id)
  expect(run.completed).toEqual(['plan', 'body'])
  expect(draftStore(directory, target).latest()).toBeUndefined()
  const failure = studioJobs(directory, target.id).find(
    (job) => job.unit === 'lab',
  )!
  expect(failure.attempts[0]).toMatchObject({
    status: 'invalid-output',
    validation: 'json-error',
  })
  expect(studioRaw(directory, target.id, failure.jobId, 0, 'raw')).toBe(
    '{"items":[,]}',
  )
  const good = vi.fn((unit: Parameters<typeof mockProvider>[3]) =>
    mockProvider(target, undefined, undefined, unit),
  )
  const goodRequest = { ...request, provider: good, runId: run.id }
  const resumed = await generateModular(goodRequest)
  expect(good.mock.calls.flat()).toEqual(['lab', 'assessment'])
  expect(resumed.draft?.grading).toEqual({
    'draft-js-09-b3-r1-q': 'option-2',
    'draft-js-09-b8-r1-q': 'option-1',
  })
  expect(
    resumed.draft?.lesson.blocks.some(({ type }) => type === 'configured-lab'),
  ).toBe(true)
  expect(loadCheckpoint(directory, run.id).receipts.plan?.jobId).toBe(
    run.jobs.plan,
  )
  good.mockClear()
  await generateModular(goodRequest)
  expect(good).not.toHaveBeenCalled()
  const rerun = await generateModular({ ...goodRequest, only: 'lab' })
  expect(good.mock.calls.flat()).toEqual(['lab'])
  expect(rerun.draft?.revision).toBe(2)
  expect(rerun.draft?.lesson).toEqual(resumed.draft?.lesson)
  expect(rerun.draft?.grading).toEqual(resumed.draft?.grading)
  expect(studioRaw(directory, target.id, failure.jobId, 0, 'raw')).toBe(
    '{"items":[,]}',
  )
})

test('combines body and lab and gives the primary outline objective a program-assigned position', async () => {
  const provider = vi.fn((unit: Parameters<typeof mockProvider>[3]) =>
    mockProvider(target, undefined, undefined, unit),
  )
  const result = await generateModular({
    root: root(),
    target,
    limits,
    signal,
    provider,
    compact: true,
  })
  expect(provider.mock.calls.flat()).toEqual([
    'plan',
    'body-and-lab',
    'assessment',
  ])
  expect(result.checkpoint.receipts.body?.jobId).toBe(
    result.checkpoint.receipts.lab?.jobId,
  )
  expect(result.draft?.lesson.objectives[0]).toBe(target.objective)
  expect(result.draft?.stages).toEqual([
    'understand',
    'understand',
    'predict',
    'experiment',
    'explain',
    'build',
    'review',
    'review',
  ])
})

test('rejects absent scoring and disallowed link destinations within an individual unit', () => {
  const invalid = structuredClone(lessonNineParts.assessment)
  invalid.prediction[0].correctOptionIndex = 5
  expect(() =>
    validateUnit(
      JSON.stringify(invalid),
      'assessment',
      target,
      lessonNineParts.plan,
    ),
  ).toThrow('评分选项')
  const unlinked = structuredClone(lessonNineParts.body)
  Object.assign(unlinked.opening[0].block, {
    paragraphs: [
      [{ kind: 'lesson-link', lessonId: 'lesson-10', text: '未开放课节' }],
    ],
  })
  expect(() =>
    validateUnit(
      JSON.stringify(unlinked),
      'body',
      target,
      lessonNineParts.plan,
    ),
  ).toThrow('链接目标')
})

test('keeps historically malformed output distinct from author revisions and preserves approved neighbors', async () => {
  const directory = root()
  const invalid = readFileSync(
    new URL('./fixtures/deepseek-lesson-09-invalid.txt', import.meta.url),
    'utf8',
  )
  await expect(
    generateDraft({
      root: directory,
      target,
      limits,
      signal,
      model: () =>
        mockProvider(target, undefined, undefined, undefined, invalid),
    }),
  ).rejects.toThrow('invalid-output')
  await performStudioAction(
    directory,
    target,
    { kind: 'whole', settings },
    options,
  )
  const store = draftStore(directory, target)
  const first = store.load(1)
  const [approved, neighbor] = first.lesson.blocks
  await performStudioAction(
    directory,
    target,
    { kind: 'review', revision: 1, blockId: approved.id },
    options,
  )
  await expect(
    performStudioAction(
      directory,
      target,
      { kind: 'regenerate', revision: 2, blockId: approved.id, settings },
      options,
    ),
  ).rejects.toThrow('已审核')
  await expect(
    performStudioAction(
      directory,
      target,
      { kind: 'whole', settings },
      options,
    ),
  ).rejects.toThrow('已审核')
  await performStudioAction(
    directory,
    target,
    { kind: 'regenerate', revision: 2, blockId: neighbor.id, settings },
    options,
  )
  expect(store.load(3).approvedBlocks).toEqual([approved.id])
  expect(store.load(3).lesson.blocks[0]).toEqual(approved)
  expect(store.load(3).lesson.blocks[1]).not.toEqual(neighbor)
  const edited = JSON.stringify({
    schemaVersion: 1,
    capabilityGaps: [],
    item: {
      stage: 'understand',
      block: { ...neighbor, title: '在调用处观察返回值' },
    },
  })
  await performStudioAction(
    directory,
    target,
    {
      kind: 'edit',
      revision: 3,
      blockId: neighbor.id,
      text: edited,
    },
    options,
  )
  expect(store.load(4)).toMatchObject({
    origin: 'author-edit',
    approvedBlocks: [approved.id],
  })
  expect(store.load(1)).toEqual(first)
  expect(
    studioJobs(directory, target.id).filter((job) => job.status === 'failed'),
  ).toHaveLength(1)
})

test('saves several author edits in one revision and preserves prior grading', async () => {
  const directory = root()
  await performStudioAction(
    directory,
    target,
    { kind: 'whole', settings },
    options,
  )
  const store = draftStore(directory, target)
  const original = store.load(1)
  const opening = original.lesson.blocks[0]
  if (opening.type !== 'explanation') throw new Error('Fixture opening missing')
  const question = original.lesson.blocks.find(
    (block) => block.type === 'prediction',
  )
  if (!question || question.type !== 'prediction')
    throw new Error('Fixture prediction missing')
  const edit = (
    block: (typeof original.lesson.blocks)[number],
    correctOption?: string,
  ) => ({
    blockId: block.id,
    text: JSON.stringify({
      schemaVersion: 1,
      capabilityGaps: [],
      item: {
        block,
        stage:
          original.stages[
            original.lesson.blocks.findIndex(({ id }) => id === block.id)
          ],
        ...(correctOption && {
          correctOption,
          objectiveIndices: original.objectiveCoverage?.[block.id] ?? [0],
        }),
      },
    }),
  })
  const nextAnswer = question.options.find(
    ({ id }) => id !== original.grading[question.questionId],
  )!.id
  const revisedOpening = edit({ ...opening, title: '改写开场' })
  const deliver = (edits: { blockId: string; text: string }[]) =>
    performStudioAction(
      directory,
      target,
      { kind: 'edit-blocks', revision: 1, edits },
      options,
    )
  await expect(
    deliver([revisedOpening, edit(question, 'missing')]),
  ).rejects.toThrow()
  expect(store.latest()).toEqual(original)
  const edits = [revisedOpening, edit(question, nextAnswer)]
  await deliver(edits)
  await expect(deliver(edits)).rejects.toThrow('新版本')
  const revised = store.load(2)
  const nextQuestion = revised.lesson.blocks.find(
    ({ id }) => id === question.id,
  )
  if (nextQuestion?.type !== 'prediction')
    throw new Error('Revised prediction missing')
  expect(revised.lesson.blocks.map(({ id }) => id)).toEqual(
    original.lesson.blocks.map(({ id }) => id),
  )
  expect(revised.lesson.blocks[0]).toMatchObject({ title: '改写开场' })
  expect(nextQuestion.questionId).not.toBe(question.questionId)
  expect(revised.grading[nextQuestion.questionId]).toBe(nextAnswer)
  expect(store.load(1)).toEqual(original)
})

test.each(['chat-json', 'responses-json-schema'] as const)(
  'captures DeepSeek configuration and preserves malformed extracted text in %s',
  async (output) => {
    const seen: Record<string, unknown>[] = []
    const raw = '{"文":"换行\\nquote: \\"","oops":,}'
    const fixtureKey = ['sk', 'offline_fixture_only'].join('-')
    const fakeFetch = vi.fn<typeof fetch>(async (_, request) => {
      seen.push(JSON.parse(String(request?.body)))
      return Response.json(
        output === 'chat-json'
          ? {
              choices: [
                {
                  finish_reason: 'stop',
                  message: { content: raw, reasoning_content: 'ignore' },
                },
              ],
            }
          : {
              status: 'completed',
              model: 'deepseek-v4-pro',
              output: [
                { type: 'reasoning', content: 'ignore' },
                {
                  type: 'message',
                  role: 'assistant',
                  content: [raw.slice(0, 13), raw.slice(13)].map((text) => ({
                    type: 'output_text',
                    text,
                  })),
                },
              ],
            },
        {
          headers: {
            'x-request-id': 'fixture-request',
            'set-cookie': 'private=fixture',
            'x-echo': fixtureKey,
          },
        },
      )
    })
    const provider = deepSeekProvider(
      {
        DEEPSEEK_API_KEY: fixtureKey,
        DEEPSEEK_OUTPUT_MODE: output,
        DEEPSEEK_MODEL: 'deepseek-v4-pro',
        DEEPSEEK_THINKING: 'high',
      },
      fakeFetch,
    )
    const { prompt, outputSchema } = modularPrompt(target, 'plan')
    const recordResponse = vi.fn()
    expect(
      (
        await provider.complete({
          ...prompt,
          outputSchema,
          signal,
          maxTokens: 4000,
          recordResponse,
        })
      ).text,
    ).toBe(raw)
    expect(recordResponse).toHaveBeenCalledWith(
      expect.objectContaining({ rawText: raw, reasoningReturned: true }),
    )
    const envelope = JSON.parse(recordResponse.mock.calls[0][0].envelope)
    expect(envelope).toMatchObject({
      status: 200,
      headers: {
        'x-request-id': 'fixture-request',
        'set-cookie': '[redacted]',
        'x-echo': '[redacted]',
      },
    })
    expect(JSON.parse(envelope.body)).toHaveProperty(
      output === 'chat-json' ? 'choices' : 'output',
    )
    expect(seen[0]).toMatchObject(
      output === 'chat-json'
        ? {
            model: 'deepseek-v4-pro',
            thinking: { type: 'enabled' },
            reasoning_effort: 'high',
            max_tokens: 4000,
          }
        : {
            model: 'deepseek-v4-pro',
            reasoning: { effort: 'high' },
            max_output_tokens: 4000,
            text: {
              format: {
                schema: {
                  required: [
                    'additionalObjectives',
                    'priorKnowledge',
                    'durationMinutes',
                    'scenario',
                  ],
                  additionalProperties: false,
                },
              },
            },
          },
    )
    expect(() => JSON.parse(raw)).toThrow(SyntaxError)
  },
)

test('gates every author endpoint before reading any content and checks mutation origin', async () => {
  const origin = 'http://localhost:5173'
  const database = vi
    .fn()
    .mockRejectedValue(new Error('database should not be called'))
  for (const [identity, expected] of [
    [null, 401],
    [false, 403],
  ] as const) {
    const handle = createStudioEndpoint({}, database, async () => identity)
    for (const view of [
      'catalog',
      'state',
      'feedback',
      'checkpoint',
      'raw',
      'sources',
      'action',
      'cancel',
    ]) {
      const response = await handle(
        new Request(origin + '/api/studio?view=' + view, {
          method: ['action', 'cancel'].includes(view) ? 'POST' : 'GET',
          headers: {
            Authorization: 'Studio obsolete-token',
            'x-role': 'author',
          },
        }),
      )
      expect(response.status).toBe(expected)
      expect(response.headers.get('cache-control')).toBe('private, no-store')
    }
  }
  const author = createStudioEndpoint(
    {
      BETTER_AUTH_URL: origin,
      BETTER_AUTH_SECRET: 'test-fixture-with-no-production-secret',
    },
    database,
    async () => 'author-fixture',
  )
  expect(
    (
      await author(
        new Request(origin + '/api/studio?view=action', {
          method: 'POST',
          headers: {
            Origin: 'https://other.example',
            'Content-Type': 'application/json',
          },
        }),
      )
    ).status,
  ).toBe(403)
  expect(database).not.toHaveBeenCalled()
  database.mockResolvedValueOnce({
    select: () => ({ from: () => ({ orderBy: async () => [] }) }),
    transaction: async (run: (tx: unknown) => Promise<unknown>) =>
      run({ execute: async () => ({ rows: [{ locked: true }] }) }),
    selectDistinctOn: (_keys: unknown, fields: Record<string, unknown>) => ({
      from: () => ({
        orderBy: async () =>
          'phase' in fields ? [{ lesson: 'lesson-09', phase: 'reviewed' }] : [],
      }),
    }),
  })
  const response = await author(
    new Request(origin + '/api/studio?view=catalog'),
  )
  expect(response.status).toBe(200)
  const catalog = await response.json()
  expect(catalog.allowPaid).toBe(false)
  expect(catalog.lessons).toHaveLength(57)
  expect(catalog.lessons).toContainEqual(
    expect.objectContaining({ id: 'lesson-09', phase: 'reviewed' }),
  )
})
