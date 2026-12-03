import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { expect, test, vi } from 'vitest'
import { ZodError } from 'zod'
import {
  generationCatalog,
  selectLesson,
} from '../server/course-generation/catalog.ts'
import { generateDraft } from '../server/course-generation/generate.ts'
import { mockProvider } from '../server/course-generation/mock.ts'
import {
  applyOutput,
  buildPrompt,
} from '../server/course-generation/protocol.ts'
import {
  deepSeekProvider,
  ModelError,
  readLimits,
} from '../server/course-generation/provider.ts'
import { draftStore } from '../server/course-generation/store.ts'

const target = selectLesson('javascript', '11')
const controller = () => new AbortController()
const mock = mockProvider(target)
const fixture = async () =>
  (
    await mock.complete({
      system: '',
      user: '',
      maxTokens: 6000,
      signal: controller().signal,
    })
  ).text
const root = () => mkdtempSync(join(tmpdir(), 'course-generation-'))
const request = () => ({
  root: root(),
  target,
  model: () => mock,
  signal: controller().signal,
  limits: readLimits({ COURSE_GENERATION_RETRIES: '0' }),
})
const readJob = (directory: string) => {
  const jobs = join(directory, 'jobs')
  const logName = readdirSync(jobs).find((name) => name.endsWith('.jsonl'))!
  const log = readFileSync(join(jobs, logName), 'utf8').trim().split('\n')
  return log.map((line) => JSON.parse(line))
}

test('uses the official 56-lesson plan and versioned prompt with a strict Schema', () => {
  expect(generationCatalog).toHaveLength(56)
  expect(new Set(generationCatalog.map(({ id }) => id)).size).toBe(56)
  expect(generationCatalog[10].prerequisites).toEqual(['lesson-10'])
  const prompt = buildPrompt(target)
  const input = JSON.parse(prompt.user)
  expect(input.outline).toHaveLength(56)
  expect(prompt.system).toContain('Course Authoring Standard（CAS）v1.0')
  expect(input).not.toHaveProperty('acceptedModuleOneExample')
  expect(input).not.toHaveProperty('teachingProtocol')
  expect(input).not.toHaveProperty('capabilities')
  expect(input.schema.properties.items).toBeDefined()
  expect(input.schema.additionalProperties).toBe(false)
  expect(input.formatExample).toMatchObject({
    stage: 'predict',
    block: { type: 'prediction' },
  })
  expect(input.linkableLessons).toContainEqual({
    id: 'scope',
    title: '词法作用域',
  })
  expect(prompt.contextHash).toBe(buildPrompt(target).contextHash)
  const lesson09 = JSON.parse(
    buildPrompt(selectLesson('javascript', '09')).user,
  )
  expect(
    lesson09.linkableLessons.map(({ id }: { id: string }) => id),
  ).toContain('lesson-09')
  expect(
    lesson09.linkableLessons.map(({ id }: { id: string }) => id),
  ).not.toContain('lesson-10')
  expect(lesson09.target.prerequisites).toEqual(['check'])
})

test('creates immutable draft revisions, skips duplicates and scopes regeneration to one block', async () => {
  const options = request()
  const first = await generateDraft(options)
  expect(first.status).toBe('generated')
  expect(first.draft.lesson.blocks[1]).toMatchObject({
    questionId: 'draft-js-11-b2-r1-q',
  })
  expect(first.draft.grading).toEqual({ 'draft-js-11-b2-r1-q': 'option-2' })
  const shouldNotCall = vi.fn(() => mock)
  expect(
    (await generateDraft({ ...options, model: shouldNotCall })).status,
  ).toBe('reused')
  expect(shouldNotCall).not.toHaveBeenCalled()
  const blockId = 'draft-js-11-b2'
  const second = await generateDraft({
    ...options,
    revision: 1,
    blockId,
    model: (prior) => mockProvider(target, prior, blockId),
  })
  expect(second.draft.revision).toBe(2)
  expect(
    second.draft.lesson.blocks.filter((block) => block.id !== blockId),
  ).toEqual(first.draft.lesson.blocks.filter((block) => block.id !== blockId))
  expect(second.draft.lesson.blocks[1]).toMatchObject({
    id: blockId,
    questionId: 'draft-js-11-b2-r2-q',
  })
  expect(second.draft.grading).toEqual({ 'draft-js-11-b2-r2-q': 'option-2' })
  const store = draftStore(options.root, target)
  expect(store.load(1)).toEqual(first.draft)
  expect(() => store.save(first.draft)).toThrow('已存在')
  await expect(
    generateDraft({ ...options, blockId, revision: 1 }),
  ).rejects.toThrow('当前草稿版本')
  const prompt = buildPrompt(target, second.draft, blockId)
  expect(prompt.user).not.toContain('grading')
  expect(prompt.system).toContain('以实际作答覆盖目标')
  expect(prompt.system).not.toContain('按观察目标选择图解')
  const input = JSON.parse(prompt.user)
  expect(input).not.toHaveProperty('configuredExamples')
  expect(input.replacement).not.toHaveProperty('lesson')
  expect(
    input.replacement.adjacent.map(({ id }: { id: string }) => id),
  ).toEqual(['draft-js-11-b1', 'draft-js-11-b3'])
})

test('generates a fresh full revision without sending or inheriting the edited draft', async () => {
  const first = await generateDraft(request())
  const options = request()
  const store = draftStore(options.root, target)
  const edited = { ...first.draft, origin: 'edited' as const }
  store.save(edited)
  const complete = vi.fn(mock.complete)
  const second = await generateDraft({
    ...options,
    model: () => ({ ...mock, complete }),
    newRevision: true,
    requireConfiguredLab: true,
  })
  expect(complete).toHaveBeenCalledTimes(1)
  const prompt = complete.mock.calls[0][0]
  expect(prompt.system).toContain('至少有一个你为当前课节原创的 configured-lab')
  expect(JSON.parse(prompt.user)).not.toHaveProperty('replacement')
  expect(second.draft.revision).toBe(2)
  expect(second.draft.origin).toBeUndefined()
  expect(second.draft.grading).toEqual({ 'draft-js-11-b2-r2-q': 'option-2' })
  expect(store.load(1)).toEqual(edited)
})

const rejected: [
  string,
  (draft: ReturnType<typeof JSON.parse>) => void,
  string | RegExp,
][] = [
  [
    'unknown fields',
    (data) => {
      data.items[0].block.html = '<script>'
    },
    /unrecognized_keys/,
  ],
  [
    'schema version',
    (data) => {
      data.schemaVersion = 2
    },
    /invalid_value/,
  ],
  [
    'duplicate aliases',
    (data) => {
      data.items[1].block.id = data.items[0].block.id
    },
    '标识重复',
  ],
  [
    'unknown linked lesson',
    (data) => {
      data.items[6].block.links[0].lessonId = 'lesson-56'
    },
    '链接目标',
  ],
  [
    'unsupported experiment runner',
    (data) => {
      data.items[2].block.runner = 'raw-javascript'
    },
    /invalid_value/,
  ],
  [
    'different lesson preset',
    (data) => {
      data.items[2].block.modes = ['nested']
    },
    '未获准',
  ],
  [
    'incomplete stages',
    (data) => {
      data.items.splice(4, 1)
    },
    '教学闭环',
  ],
  [
    'mismatched grading',
    (data) => {
      data.items[1].correctOption = 'unknown'
    },
    '评分选项',
  ],
  [
    'mismatched objective',
    (data) => {
      data.objectives[0] = '其他课节'
    },
    '正式总纲',
  ],
  [
    'missing prior knowledge',
    (data) => {
      data.priorKnowledge = []
    },
    '正式总纲',
  ],
  [
    'dangerous text',
    (data) => {
      data.items[0].block.paragraphs[0][0].text = '<img src=x onerror=alert(1)>'
    },
    '危险执行',
  ],
  [
    'dynamic code execution',
    (data) => {
      data.items[1].block.sample.source = 'eval(input)'
    },
    '危险执行',
  ],
]

test.each(rejected)('rejects %s', async (_, mutate, message) => {
  const data = JSON.parse(await fixture())
  mutate(data)
  expect(() => applyOutput(JSON.stringify(data), target)).toThrow(message)
})

test('requires a capability gap and a manual procedure when a preset is unavailable', async () => {
  const data = JSON.parse(await fixture())
  data.items[2].block = {
    type: 'concept',
    id: 'walkthrough',
    title: '手工推演',
    steps: [[{ kind: 'text', text: '依次查找每一层。' }]],
  }
  expect(() => applyOutput(JSON.stringify(data), target)).toThrow('能力缺口')
  data.capabilityGaps = ['提供可切换查找路径的状态图']
  expect(applyOutput(JSON.stringify(data), target).capabilityGaps).toEqual(
    data.capabilityGaps,
  )
})

test('retains the malformed model excerpt as a repeatable offline rejection', async () => {
  const raw = readFileSync(
    new URL('./fixtures/deepseek-lesson-09-invalid.txt', import.meta.url),
    'utf8',
  )
  const lesson09 = selectLesson('javascript', '09')
  expect(() => applyOutput(raw, lesson09)).toThrow(SyntaxError)
  const options = { ...request(), target: lesson09 }
  const transport = vi.fn(async () =>
    Response.json({
      model: 'deepseek-flash',
      choices: [{ finish_reason: 'stop', message: { content: raw } }],
    }),
  )
  const provider = deepSeekProvider(
    { DEEPSEEK_API_KEY: ['sk', 'offline_fixture_only'].join('-') },
    transport,
  )
  await expect(
    generateDraft({ ...options, model: () => provider }),
  ).rejects.toThrow('invalid-output')
  expect(readJob(options.root).at(-1)).toMatchObject({
    calls: 1,
    status: 'failed',
    attempts: [{ validation: 'json-error' }],
  })
  expect(draftStore(options.root, lesson09).latest()).toBeUndefined()
})

test('requires score keys and legal stage blocks in Schema and checks stage order, live links and objective coverage separately', async () => {
  const raw = await fixture()
  const missing = JSON.parse(raw)
  delete missing.items[1].correctOption
  expect(() => applyOutput(JSON.stringify(missing), target)).toThrow(ZodError)
  const extra = JSON.parse(raw)
  extra.items[4].correctOption = 'fake-answer'
  expect(() => applyOutput(JSON.stringify(extra), target)).toThrow(ZodError)
  const misplaced = JSON.parse(raw)
  const cell = [{ kind: 'text', text: '值' }]
  misplaced.items[2].block = {
    type: 'comparison-table',
    id: 'table',
    title: '对比',
    headings: ['输入', '做法', '结果'],
    rows: [
      [cell, cell, cell],
      [cell, cell, cell],
    ],
  }
  expect(() => applyOutput(JSON.stringify(misplaced), target)).toThrow(ZodError)
  const ordered = JSON.parse(raw)
  ordered.items.splice(2, 2, ordered.items[3], ordered.items[2])
  expect(() => applyOutput(JSON.stringify(ordered), target)).toThrow('教学闭环')
  const unopened = JSON.parse(raw)
  unopened.items[6].block.links[0].lessonId = 'lesson-10'
  expect(() => applyOutput(JSON.stringify(unopened), target)).toThrow(
    '链接目标',
  )
  const uncovered = JSON.parse(raw)
  uncovered.items[4].objectiveIndices = [0]
  expect(() => applyOutput(JSON.stringify(uncovered), target)).toThrow(
    '未被练习覆盖',
  )
  uncovered.items[4].objectiveIndices = [0, 1]
  expect(
    applyOutput(JSON.stringify(uncovered), target).objectiveCoverage,
  ).toEqual({ 'draft-js-11-b2': [0], 'draft-js-11-b5': [0, 1] })
  uncovered.items[4].objectiveIndices = [2]
  expect(() => applyOutput(JSON.stringify(uncovered), target)).toThrow(
    '不存在的学习目标',
  )
})

test('records transient attempts and refuses concurrent requests', async () => {
  const options = request()
  let calls = 0
  const running = generateDraft({
    ...options,
    limits: { ...options.limits, retries: 1 },
    model: () => ({
      ...mock,
      async complete(input) {
        if (++calls === 1) throw new ModelError('rate-limit')
        return mock.complete(input)
      },
    }),
  })
  await expect(generateDraft(options)).rejects.toThrow('已有本地生成任务')
  const result = await running
  expect(result.draft.generation?.attempts.map(({ status }) => status)).toEqual(
    ['rate-limit', 'succeeded'],
  )
  expect(readJob(options.root).at(-1)).toMatchObject({
    status: 'succeeded',
    draftRevision: 1,
    calls: 2,
    estimatedUsd: null,
  })
})

test.each(['timeout', 'cancelled'] as const)(
  'logs %s without committing a draft',
  async (status) => {
    const options = request()
    const cancellation = controller()
    const running = generateDraft({
      ...options,
      signal: cancellation.signal,
      limits: { ...options.limits, timeout: 15 },
      model: () => ({
        ...mock,
        async complete({ signal }) {
          await delay(1000, undefined, { signal })
          throw new Error('test should abort')
        },
      }),
    })
    if (status === 'cancelled') cancellation.abort()
    await expect(running).rejects.toThrow(status)
    expect(readJob(options.root).at(-1)).toMatchObject({
      status: status === 'timeout' ? 'failed' : 'cancelled',
      calls: 1,
      attempts: [{ status, estimatedUsd: null, usage: null }],
    })
    expect(draftStore(options.root, target).latest()).toBeUndefined()
  },
)

test('uses the verified DeepSeek JSON protocol and separates usage from invalid finishes', async () => {
  const mockKey = ['sk', 'offline_fixture_only'].join('-')
  const response = (finish: string) =>
    Response.json({
      choices: [{ finish_reason: finish, message: { content: '{}' } }],
      usage: {
        prompt_tokens: 100,
        completion_tokens: 20,
        prompt_cache_hit_tokens: 7,
      },
    })
  const fetcher = vi
    .fn<typeof fetch>()
    .mockImplementationOnce(async () => response('stop'))
    .mockImplementationOnce(async () => response('length'))
  const provider = deepSeekProvider({ DEEPSEEK_API_KEY: mockKey }, fetcher)
  const input = {
    system: 'Return json.',
    user: '{}',
    maxTokens: 6000,
    signal: controller().signal,
  }
  const { usage, text } = await provider.complete(input)
  expect(text).toBe('{}')
  expect(usage).toEqual({ input: 100, output: 20, cachedInput: 7 })
  expect(provider.estimate(usage!)).toBeCloseTo(0.000051942, 10)
  const [url, init] = fetcher.mock.calls[0]
  expect(url).toBe('https://api.deepseek.com/chat/completions')
  expect(init?.signal).toBe(input.signal)
  expect(JSON.parse(String(init?.body))).toMatchObject({
    model: 'deepseek-flash',
    max_tokens: 6000,
    thinking: { type: 'disabled' },
    response_format: { type: 'json_object' },
    stream: false,
  })
  await expect(provider.complete(input)).rejects.toMatchObject({
    status: 'truncated',
    usage,
  })
  expect(() =>
    deepSeekProvider({ VITE_DEEPSEEK_API_KEY: mockKey }, fetcher),
  ).toThrow('DEEPSEEK_API_KEY')
  expect(() => readLimits({ COURSE_GENERATION_RETRIES: '5' })).toThrow(
    '配置无效',
  )
})

test.each([
  ['length', '{"items":[', 'truncated', undefined],
  ['stop', '   ', 'blank', undefined],
  ['stop', '{"items":[', 'invalid-output', 'json-error'],
  ['stop', '{}', 'invalid-output', 'schema-error'],
])(
  'archives a rejected DeepSeek response with finish %s and text %j',
  async (finish, raw, status, validation) => {
    const options = request()
    const fetcher = vi.fn(async () =>
      Response.json({
        model: 'deepseek-flash',
        choices: [{ finish_reason: finish, message: { content: raw } }],
        usage: {
          prompt_tokens: 100,
          completion_tokens: 20,
          prompt_cache_hit_tokens: 7,
        },
      }),
    )
    const provider = deepSeekProvider(
      { DEEPSEEK_API_KEY: ['sk', 'offline_fixture_only'].join('-') },
      fetcher,
    )
    await expect(
      generateDraft({ ...options, model: () => provider }),
    ).rejects.toThrow(status)
    expect(fetcher).toHaveBeenCalledTimes(1)
    const job = readJob(options.root).at(-1)
    expect(job).toMatchObject({
      status: 'failed',
      calls: 1,
      requestOptions: { thinking: { type: 'disabled' } },
      attempts: [
        {
          status,
          elapsedMs: expect.any(Number),
          usage: { input: 100, output: 20, cachedInput: 7 },
          response: {
            httpStatus: 200,
            model: 'deepseek-flash',
            finishReason: finish,
            reasoningReturned: false,
          },
        },
      ],
    })
    expect(job.attempts[0].validation).toBe(validation)
    expect(
      readFileSync(
        join(options.root, 'jobs', job.attempts[0].response.rawFile),
        'utf8',
      ),
    ).toBe(raw)
    expect(draftStore(options.root, target).latest()).toBeUndefined()
  },
)

test('archives the raw response separately from the validated draft', async () => {
  const options = request()
  const raw = await fixture()
  const fetcher = vi.fn(async () =>
    Response.json({
      model: 'deepseek-flash',
      choices: [{ finish_reason: 'stop', message: { content: raw } }],
    }),
  )
  const provider = deepSeekProvider(
    { DEEPSEEK_API_KEY: ['sk', 'offline_fixture_only'].join('-') },
    fetcher,
  )
  const { draft } = await generateDraft({ ...options, model: () => provider })
  expect(draft.generation?.attempts[0]).toMatchObject({
    status: 'succeeded',
    validation: 'passed',
    response: { model: 'deepseek-flash', finishReason: 'stop' },
  })
  const rawFile = draft.generation?.attempts[0].response?.rawFile
  expect(rawFile).toBeDefined()
  expect(readFileSync(join(options.root, 'jobs', rawFile!), 'utf8')).toBe(raw)
  expect(draftStore(options.root, target).load(1).lesson).toEqual(draft.lesson)
})

const responsesEnv = {
  DEEPSEEK_API_KEY: ['sk', 'offline_fixture_only'].join('-'),
  DEEPSEEK_OUTPUT_MODE: 'responses-json-schema',
}

test('archives the redacted Responses rejection and keeps the one-attempt limit', async () => {
  const options = request()
  const errorBody = {
    error: {
      message: 'Unsupported schema keyword',
      param: 'text.format.schema',
    },
    credential: responsesEnv.DEEPSEEK_API_KEY,
  }
  const transport = vi.fn<typeof fetch>(async () =>
    Response.json(errorBody, { status: 400 }),
  )
  const provider = deepSeekProvider(responsesEnv, transport)
  await expect(
    generateDraft({ ...options, model: () => provider }),
  ).rejects.toThrow('rejected')
  expect(transport).toHaveBeenCalledTimes(1)
  expect(transport.mock.calls[0][0]).toBe('https://api.deepseek.com/responses')
  const job = readJob(options.root).at(-1)
  expect(job.calls).toBe(1)
  const attempt = job.attempts[0]
  expect(attempt.response.httpStatus).toBe(400)
  const archived = readFileSync(
    join(options.root, 'jobs', attempt.response.errorFile),
    'utf8',
  )
  expect(JSON.parse(archived)).toEqual({
    ...errorBody,
    credential: '[redacted]',
  })
  expect(draftStore(options.root, target).latest()).toBeUndefined()
})

test('uses the opt-in Responses transport with a conservative generation Schema', async () => {
  const original = await fixture()
  const response = () =>
    Response.json({
      model: 'deepseek-flash',
      status: 'completed',
      output: [
        {
          type: 'message',
          role: 'assistant',
          content: [
            { type: 'output_text', text: original.slice(0, 80) },
            { type: 'output_text', text: original.slice(80) },
          ],
        },
      ],
      usage: {
        input_tokens: 1000,
        output_tokens: 250,
        input_tokens_details: { cached_tokens: 10 },
      },
    })
  const transport = vi.fn<typeof fetch>(async () => response())
  const provider = deepSeekProvider(responsesEnv, transport)
  const options = request()
  const { draft } = await generateDraft({ ...options, model: () => provider })
  const [url, init] = transport.mock.calls[0]
  expect(url).toBe('https://api.deepseek.com/responses')
  const body = JSON.parse(String(init?.body))
  expect(body).toMatchObject({
    model: 'deepseek-flash',
    max_output_tokens: 6000,
    stream: false,
    reasoning: { effort: 'none' },
    text: {
      format: {
        type: 'json_schema',
        schema: { type: 'object', required: expect.arrayContaining(['items']) },
      },
    },
  })
  expect(body).not.toHaveProperty('tools')
  expect(body.text.format).not.toHaveProperty('strict')
  const schema = JSON.stringify(body.text.format.schema)
  expect(schema).toContain(
    '"required":["stage","block","correctOption","objectiveIndices"]',
  )
  expect(schema).not.toMatch(
    /"(?:\$ref|prefixItems|pattern|minItems|maxItems|oneOf)":/,
  )
  expect(draft.generation?.attempts[0]).toMatchObject({
    validation: 'passed',
    response: { finishReason: 'completed', reasoningReturned: false },
    usage: { input: 1000, output: 250, cachedInput: 10 },
  })
  await provider.complete({
    system: 'json',
    user: '{}',
    maxTokens: 6000,
    singleBlock: true,
    signal: controller().signal,
  })
  const blockRequest = JSON.parse(String(transport.mock.calls[1][1]?.body))
  expect(blockRequest.text.format.schema.required).toContain('item')
  expect(blockRequest.text.format.schema.required).not.toContain('items')
})

test('archives incomplete Responses text and rejects tool output without switching transport', async () => {
  const options = request()
  const raw = '{"items":['
  const transport = vi
    .fn<typeof fetch>()
    .mockImplementationOnce(async () =>
      Response.json({
        model: 'deepseek-flash',
        status: 'incomplete',
        incomplete_details: { reason: 'max_output_tokens' },
        output: [
          {
            type: 'message',
            role: 'assistant',
            content: [{ type: 'output_text', text: raw }],
          },
        ],
      }),
    )
    .mockImplementationOnce(async () =>
      Response.json({
        model: 'deepseek-flash',
        status: 'completed',
        output: [{ type: 'function_call' }],
      }),
    )
  const provider = deepSeekProvider(responsesEnv, transport)
  await expect(
    generateDraft({ ...options, model: () => provider }),
  ).rejects.toThrow('truncated')
  const attempt = readJob(options.root).at(-1).attempts[0]
  expect(attempt.response.finishReason).toBe('max_output_tokens')
  expect(
    readFileSync(join(options.root, 'jobs', attempt.response.rawFile), 'utf8'),
  ).toBe(raw)
  await expect(
    provider.complete({
      system: 'json',
      user: '{}',
      maxTokens: 6000,
      signal: controller().signal,
    }),
  ).rejects.toMatchObject({ status: 'invalid-output' })
  expect(transport.mock.calls.map(([url]) => url)).toEqual(
    Array(2).fill('https://api.deepseek.com/responses'),
  )
})
