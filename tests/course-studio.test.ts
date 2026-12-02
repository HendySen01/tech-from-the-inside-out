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
    for (const view of ['catalog', 'state', 'feedback', 'raw', 'action']) {
      const response = await handle(
        new Request(origin + '/api/studio?view=' + view, {
          method: view === 'action' ? 'POST' : 'GET',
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
  expect(
    (await author(new Request(origin + '/api/studio?view=catalog'))).status,
  ).toBe(200)
  expect(database).not.toHaveBeenCalled()
})
