import { randomUUID } from 'node:crypto'
import { beforeEach, expect, test, vi } from 'vitest'
import { createLearningEndpoint } from '../server/learning/http.ts'
import { learningChange, learningKey } from '../shared/learning.ts'

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  read: vi.fn(),
  write: vi.fn(),
  import: vi.fn(),
}))

vi.mock('../server/auth/runtime.ts', () => ({
  authProvider: () => async () => ({ api: { getSession: mocks.session } }),
}))
vi.mock('../server/learning/store.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../server/learning/store.ts')>()),
  readLearning: mocks.read,
  writeLearning: mocks.write,
  importLearning: mocks.import,
}))

const origin = 'http://localhost:5173'
const path = origin + '/api/learning'
const version = { course: 'javascript', version: 1 }
const handle = createLearningEndpoint(
  {
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: 'only-a-test-fixture-with-no-real-secrets',
  },
  async () => ({}) as never,
)

function snapshot() {
  return handle(new Request(path + '?course=javascript&version=1&userId=other'))
}

function post(
  body: unknown,
  scope: string,
  headers: Record<string, string> = {},
) {
  return handle(
    new Request(path, {
      method: 'POST',
      headers: {
        Origin: origin,
        'Content-Type': 'application/json',
        'X-Learning-Scope': scope,
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  )
}

function operation(change: unknown) {
  return {
    ...version,
    action: 'save',
    operation: { id: randomUUID(), baseRevision: 0, change },
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.session.mockResolvedValue({ user: { id: 'current' } })
  mocks.read.mockResolvedValue({
    history: {},
    records: [],
    courseComplete: false,
  })
})

test('uses the session owner for reads and rejects a proof from a different account', async () => {
  const response = await snapshot()
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  const { owner, scope } = await response.json()
  expect(owner).toBe('current')
  expect(mocks.read).toHaveBeenCalledWith(expect.anything(), 'current', version)

  const save = operation({ kind: 'completion', lesson: 'values', done: true })
  mocks.session.mockResolvedValueOnce({ user: { id: 'other' } })
  expect((await post(save, scope)).status).toBe(403)
  expect(mocks.write).not.toHaveBeenCalled()

  mocks.write.mockResolvedValueOnce({ replayed: false, record: {} })
  expect((await post(save, scope)).status).toBe(200)
  expect(mocks.write).toHaveBeenCalledWith(
    expect.anything(),
    'current',
    expect.objectContaining(version),
    save.operation,
  )
})

test('validates question choices, experiment modes and injected ownership before writes', async () => {
  const { scope } = await (await snapshot()).json()
  for (const input of [
    operation({
      kind: 'answer',
      question: 'nested-output',
      choice: 'object-a',
    }),
    operation({
      kind: 'experiment',
      experiment: 'primitive-values',
      preset: 'alias',
    }),
    operation({ kind: 'draft', preset: 'copy', text: 'a\0b' }),
    { ...operation({ kind: 'practice', text: 'valid' }), userId: 'other' },
  ]) {
    expect((await post(input, scope)).status).toBe(400)
  }
  const valid = operation({ kind: 'completion', lesson: 'values', done: true })
  expect(
    (await post(valid, scope, { Origin: 'https://other.test' })).status,
  ).toBe(403)
  expect(mocks.write).not.toHaveBeenCalled()

  mocks.session.mockResolvedValue(null)
  expect((await snapshot()).status).toBe(401)
  expect((await post(valid, scope)).status).toBe(401)
  expect(mocks.write).not.toHaveBeenCalled()
})

test('reports current revision on conflicts and uses a separate import path', async () => {
  const { RevisionConflict, ReusedOperation, MissingCurriculum } =
    await import('../server/learning/store.ts')
  const { scope } = await (await snapshot()).json()
  const change = { kind: 'completion', lesson: 'values', done: true } as const
  const current = {
    key: 'completion:values',
    revision: 2,
    change,
    output: null,
    updatedAt: new Date().toISOString(),
  }
  mocks.write.mockRejectedValueOnce(new RevisionConflict(current))
  const collision = await post(operation(change), scope)
  expect(collision.status).toBe(409)
  expect(await collision.json()).toEqual({
    error: 'revision_conflict',
    current,
  })

  mocks.write.mockRejectedValueOnce(new ReusedOperation())
  expect((await post(operation(change), scope)).status).toBe(409)
  mocks.write.mockRejectedValueOnce(new MissingCurriculum())
  expect((await post(operation(change), scope)).status).toBe(404)

  mocks.import.mockResolvedValueOnce([])
  expect(
    await (
      await post({ ...version, action: 'import', changes: [change] }, scope)
    ).json(),
  ).toEqual({ imported: [] })
  expect(mocks.import).toHaveBeenCalledTimes(1)
})

test('keeps the old draft key and accepts independent new activities', async () => {
  const { scope } = await (await snapshot()).json()
  mocks.write.mockResolvedValue({ replayed: false, record: {} })
  for (const [draft, key] of [
    [{ kind: 'practice', text: 'original' }, 'practice:copy-practice'],
    [
      { kind: 'practice', practice: 'scope-practice', text: 'nested' },
      'practice:scope-practice',
    ],
    [
      { kind: 'practice', practice: 'stack-practice', text: 'calls' },
      'practice:stack-practice',
    ],
    [
      { kind: 'answer', question: 'scope-output', choice: 'twelve' },
      'answer:scope-output',
    ],
    [
      {
        kind: 'experiment',
        experiment: 'stack-walkthrough',
        preset: 'call-stack',
      },
      'experiment:stack-walkthrough:call-stack',
    ],
  ] as const) {
    expect(learningKey(learningChange.parse(draft))).toBe(key)
    expect((await post(operation(draft), scope)).status).toBe(200)
  }
  expect(
    (
      await post(
        operation({ kind: 'practice', practice: 'missing', text: '' }),
        scope,
      )
    ).status,
  ).toBe(400)
})
