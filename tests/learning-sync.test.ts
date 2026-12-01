// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createApp, defineComponent, h, type App } from 'vue'
import type { LearningOperation, LearningRecord } from '../shared/learning.ts'
import { useLearningSync } from '../src/learning/sync'

const queueKey = 'phase02c.sync-test'
let app: App | undefined

function mountSync() {
  let sync!: ReturnType<typeof useLearningSync>
  app = createApp(
    defineComponent({
      setup() {
        sync = useLearningSync('owner', queueKey, vi.fn())
        return () => h('div')
      },
    }),
  )
  app.mount(document.createElement('div'))
  return sync
}

function record(revision: number, text: string): LearningRecord {
  return {
    key: 'draft:copy',
    revision,
    change: { kind: 'draft', preset: 'copy', text },
    output: null,
    updatedAt: '2026-12-01T00:00:00.000Z',
  }
}

function snapshot(records: LearningRecord[] = []) {
  return Response.json({
    owner: 'owner',
    scope: 'fixture',
    records,
    history: {},
    courseComplete: false,
  })
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  app?.unmount()
  app = undefined
  sessionStorage.clear()
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('coalesces unsent drafts and retries the same operation after a failed request', async () => {
  const sent: LearningOperation[] = []
  const fetch = vi.fn(async (_url: string, options: RequestInit) => {
    if (!options?.method) return snapshot()
    const operation = JSON.parse(String(options.body))
      .operation as LearningOperation
    sent.push(operation)
    if (sent.length === 1) throw new TypeError('Network unavailable.')
    return Response.json({ record: record(1, 'final') })
  })
  vi.stubGlobal('fetch', fetch)
  const sync = mountSync()
  await vi.advanceTimersByTimeAsync(0)
  sync.set({ kind: 'draft', preset: 'copy', text: 'first' })
  sync.set({ kind: 'draft', preset: 'copy', text: 'final' })
  await vi.advanceTimersByTimeAsync(649)
  expect(sent).toHaveLength(0)

  await vi.advanceTimersByTimeAsync(1)
  expect(sync.offline.value).toBe(true)
  expect(sync.current('draft:copy')).toEqual({
    kind: 'draft',
    preset: 'copy',
    text: 'final',
  })
  expect(JSON.parse(sessionStorage.getItem(queueKey) ?? '[]')).toHaveLength(1)
  sync.retry()
  await vi.advanceTimersByTimeAsync(0)
  expect(sent).toHaveLength(2)
  expect(sent[1]).toEqual(sent[0])
  expect(sync.records.value['draft:copy'].revision).toBe(1)
  expect(sessionStorage.getItem(queueKey)).toBeNull()
})

test('keeps local edits on conflict and discards a delayed older snapshot', async () => {
  let releaseOld!: (response: Response) => void
  const old = new Promise<Response>((resolve) => {
    releaseOld = resolve
  })
  let reads = 0
  const sent: LearningOperation[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, options: RequestInit) => {
      if (!options?.method)
        return ++reads === 1 ? snapshot([record(1, 'original')]) : old
      sent.push(JSON.parse(String(options.body)).operation)
      return sent.length === 1
        ? Response.json(
            { error: 'revision_conflict', current: record(2, 'cloud') },
            { status: 409 },
          )
        : Response.json({ record: record(3, 'local') })
    }),
  )
  const sync = mountSync()
  await vi.advanceTimersByTimeAsync(0)
  sync.set({ kind: 'draft', preset: 'copy', text: 'local' })
  await vi.advanceTimersByTimeAsync(650)
  expect(sync.conflicts.value).toEqual(['draft:copy'])
  expect(sync.current('draft:copy')).toEqual({
    kind: 'draft',
    preset: 'copy',
    text: 'local',
  })
  expect(sync.records.value['draft:copy'].change).toEqual({
    kind: 'draft',
    preset: 'copy',
    text: 'cloud',
  })
  sync.retry()
  sync.resolve('draft:copy', true)
  await vi.advanceTimersByTimeAsync(1)
  expect(sent[1].id).not.toBe(sent[0].id)
  expect(sent[1].baseRevision).toBe(2)
  releaseOld(snapshot([record(1, 'original')]))
  await vi.advanceTimersByTimeAsync(0)
  expect(sync.records.value['draft:copy'].revision).toBe(3)
  expect(sync.conflicts.value).toEqual([])
})

test('recovers an unconfirmed draft after the original tab storage is gone', async () => {
  const sent: LearningOperation[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, options: RequestInit) => {
      if (!options?.method) return snapshot()
      sent.push(JSON.parse(String(options.body)).operation)
      return Response.json({ record: record(1, 'restored') })
    }),
  )
  const first = mountSync()
  await vi.advanceTimersByTimeAsync(0)
  first.set({ kind: 'draft', preset: 'copy', text: 'restored' })
  app?.unmount()
  sessionStorage.clear()

  const reopened = mountSync()
  await vi.advanceTimersByTimeAsync(650)
  expect(reopened.recovery.value).toHaveLength(1)
  expect(reopened.current('draft:copy')).toBeUndefined()
  expect(sent).toHaveLength(0)

  reopened.recoverDrafts()
  await vi.advanceTimersByTimeAsync(1)
  expect(reopened.current('draft:copy')).toEqual({
    kind: 'draft',
    preset: 'copy',
    text: 'restored',
  })
  expect(sent).toHaveLength(1)
  expect(localStorage.length).toBe(0)
})
