import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { expect, test, vi } from 'vitest'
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
  expect(input.acceptedModuleOneExample.id).toBe('values')
  expect(input.schema.properties.items).toBeDefined()
  expect(input.schema.additionalProperties).toBe(false)
  expect(input.linkableLessons).toContainEqual({
    id: 'scope',
    title: '词法作用域',
  })
  expect(prompt.contextHash).toBe(buildPrompt(target).contextHash)
  const lesson09 = JSON.parse(
    buildPrompt(selectLesson('javascript', '09')).user,
  )
  expect(
    lesson09.prerequisiteExamples.map(({ id }: { id: string }) => id),
  ).toEqual(['check'])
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
  expect(buildPrompt(target, second.draft, blockId).user).not.toContain(
    'grading',
  )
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
  expect(result.draft.generation.attempts.map(({ status }) => status)).toEqual([
    'rate-limit',
    'succeeded',
  ])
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
  expect(draft.generation.attempts[0]).toMatchObject({
    status: 'succeeded',
    validation: 'passed',
    response: { model: 'deepseek-flash', finishReason: 'stop' },
  })
  const rawFile = draft.generation.attempts[0].response!.rawFile!
  expect(readFileSync(join(options.root, 'jobs', rawFile), 'utf8')).toBe(raw)
  expect(draftStore(options.root, target).load(1).lesson).toEqual(draft.lesson)
})
