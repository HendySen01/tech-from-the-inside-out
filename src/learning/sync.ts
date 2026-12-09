import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import {
  learningChange,
  learningCourse,
  learningKey,
  learningOperation,
  quizIds,
  type LearningChange,
  type LearningOperation,
  type LearningRecord,
  type LearningSnapshot,
} from '../../shared/learning'

type Pending = {
  operation: LearningOperation
  started: boolean
  due: number
  conflict?: boolean
}

const debounce = 650
const requestTimeout = 15_000
const api = '/api/learning'
const query = new URLSearchParams({
  course: learningCourse.course,
  version: String(learningCourse.version),
})
const keyOf = (item: Pending) => learningKey(item.operation.change)
const sameChange = (a: LearningChange | undefined, b: LearningChange) =>
  a !== undefined &&
  JSON.stringify(learningChange.parse(a)) === JSON.stringify(b)

function parseQueue(raw: string | null): Pending[] {
  try {
    const values: unknown = JSON.parse(raw ?? '[]')
    if (!Array.isArray(values)) return []
    return values.flatMap((item) => {
      const operation = learningOperation.safeParse(item?.operation)
      if (!operation.success) return []
      return [
        {
          operation: operation.data,
          started: item.started === true,
          due:
            typeof item.due === 'number' && Number.isFinite(item.due)
              ? item.due
              : Date.now(),
          conflict: item.conflict === true,
        },
      ]
    })
  } catch {
    return []
  }
}

function readQueue(key: string): Pending[] {
  try {
    return parseQueue(sessionStorage.getItem(key))
  } catch {
    return []
  }
}

const isText = (item: Pending) =>
  ['draft', 'practice', 'coding-challenge'].includes(item.operation.change.kind)

export function useLearningSync(
  owner: string,
  pendingKey: string,
  onSessionChanged: () => void,
) {
  const records = shallowRef<Record<string, LearningRecord>>({})
  const history = shallowRef<LearningSnapshot['history']>({})
  const queue = shallowRef(readQueue(pendingKey))
  const recovery = shallowRef<Pending[]>([])
  const backupPrefix = pendingKey + '.draft.'
  const scope = ref('')
  const offline = ref(false)
  const storageError = ref(false)
  const validationError = ref(false)
  const unavailable = ref(false)
  const importing = ref(false)
  const importStatus = ref('')
  const request = new AbortController()
  const signal = () =>
    AbortSignal.any([request.signal, AbortSignal.timeout(requestTimeout)])
  let channel: BroadcastChannel | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let polling: ReturnType<typeof setInterval> | undefined
  let refreshPending = false
  let refreshAgain = false
  let writing = false
  let retryAt = 0
  let failures = 0

  const conflicts = computed(() => [
    ...new Set(queue.value.filter((item) => item.conflict).map(keyOf)),
  ])
  const conflictKeys = computed(() => new Set(conflicts.value))
  const ready = computed(() => scope.value !== '')

  function updateQueue(items: Pending[]) {
    const previous = queue.value
    queue.value = items
    let stored = true
    try {
      if (items.length)
        sessionStorage.setItem(pendingKey, JSON.stringify(items))
      else sessionStorage.removeItem(pendingKey)
    } catch {
      stored = false
    }
    try {
      const textEdits = items.filter(isText)
      for (const item of textEdits) {
        if (!previous.includes(item)) {
          localStorage.setItem(
            backupPrefix + item.operation.id,
            JSON.stringify([item]),
          )
        }
      }
      const kept = new Set(textEdits.map(({ operation }) => operation.id))
      for (const { operation } of previous.filter(isText)) {
        if (!kept.has(operation.id))
          localStorage.removeItem(backupPrefix + operation.id)
      }
    } catch {
      stored = false
    }
    storageError.value = !stored
  }

  function readRecovery() {
    try {
      const known = new Set(queue.value.map(({ operation }) => operation.id))
      recovery.value = Object.keys(localStorage)
        .filter((key) => key.startsWith(backupPrefix))
        .flatMap((key) => parseQueue(localStorage.getItem(key)))
        .filter((item) => isText(item) && !known.has(item.operation.id))
        .sort(
          (a, b) =>
            a.operation.baseRevision - b.operation.baseRevision ||
            a.due - b.due,
        )
    } catch {
      recovery.value = []
    }
  }

  function recoverDrafts() {
    readRecovery()
    const editing = new Set(queue.value.map(keyOf))
    updateQueue([
      ...queue.value,
      ...recovery.value.filter((item) => !editing.has(keyOf(item))),
    ])
    readRecovery()
    schedule()
  }

  function current(key: string) {
    return (
      queue.value.filter((item) => keyOf(item) === key).at(-1)?.operation
        .change ?? records.value[key]?.change
    )
  }

  function accept(incoming: LearningRecord[]) {
    const next = { ...records.value }
    for (const item of incoming) {
      if ((next[item.key]?.revision ?? 0) < item.revision) next[item.key] = item
    }
    records.value = next
  }

  function send(
    action:
      | { action: 'save'; operation: LearningOperation }
      | { action: 'import'; changes: LearningChange[] },
  ) {
    return fetch(api, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'X-Learning-Scope': scope.value,
      },
      body: JSON.stringify({ ...learningCourse, ...action }),
      signal: signal(),
    })
  }

  function loseSession() {
    request.abort()
    onSessionChanged()
  }

  async function refresh() {
    if (request.signal.aborted) return
    if (refreshPending) {
      refreshAgain = true
      return
    }
    refreshPending = true
    try {
      const result = await fetch(`${api}?${query}`, {
        signal: signal(),
        cache: 'no-store',
      })
      if (result.status === 401) return loseSession()
      if (!result.ok) throw new Error('Learning data unavailable.')
      const snapshot: LearningSnapshot = await result.json()
      if (request.signal.aborted) return
      if (snapshot.owner !== owner) return loseSession()
      accept(snapshot.records)
      const next = { ...history.value }
      for (const question of quizIds) {
        const entry = snapshot.history[question]
        if (
          entry &&
          (entry.recent[0]?.number ?? 0) >=
            (next[question]?.recent[0]?.number ?? 0)
        ) {
          next[question] = entry
        }
      }
      history.value = next
      scope.value = snapshot.scope
      readRecovery()
      if (!failures) offline.value = false
      schedule()
    } catch {
      if (request.signal.aborted) return
      offline.value = true
    } finally {
      refreshPending = false
      if (refreshAgain) {
        refreshAgain = false
        void refresh()
      }
    }
  }

  function schedule() {
    clearTimeout(timer)
    if (request.signal.aborted || writing || !ready.value || unavailable.value)
      return
    const firstForEachKey = new Map<string, Pending>()
    for (const item of queue.value) {
      const key = keyOf(item)
      if (!conflictKeys.value.has(key) && !firstForEachKey.has(key))
        firstForEachKey.set(key, item)
    }
    const next = [...firstForEachKey.values()].sort((a, b) => a.due - b.due)[0]
    if (!next) return
    timer = setTimeout(
      () => void flush(next),
      Math.max(0, Math.max(next.due, retryAt) - Date.now()),
    )
  }

  function set(change: LearningChange) {
    if (request.signal.aborted) return
    validationError.value = !learningChange.safeParse(change).success
    if (validationError.value) return
    const key = learningKey(change)
    if (change.kind !== 'experiment' && sameChange(current(key), change)) return
    const tail = queue.value.filter((item) => keyOf(item) === key).at(-1)
    const coalesce =
      change.kind === 'draft' ||
      change.kind === 'practice' ||
      change.kind === 'coding-challenge' ||
      change.kind === 'position'
    if (tail && !tail.started && !tail.conflict && coalesce) {
      updateQueue(
        queue.value.map((item) =>
          item === tail
            ? {
                ...item,
                operation: {
                  ...item.operation,
                  id: crypto.randomUUID(),
                  change,
                },
                due: Date.now() + debounce,
              }
            : item,
        ),
      )
    } else {
      const baseRevision = tail
        ? tail.operation.baseRevision + 1
        : (records.value[key]?.revision ?? 0)
      updateQueue([
        ...queue.value,
        {
          operation: { id: crypto.randomUUID(), baseRevision, change },
          started: false,
          due: Date.now() + (coalesce ? debounce : 0),
        },
      ])
    }
    schedule()
  }

  async function flush(item: Pending) {
    if (request.signal.aborted || !queue.value.includes(item)) return
    writing = true
    const { operation } = item
    const key = keyOf(item)
    const sent = { ...item, started: true }
    updateQueue(queue.value.map((entry) => (entry === item ? sent : entry)))
    try {
      const result = await send({ action: 'save', operation })
      const payload = await result.json()
      if (request.signal.aborted) return
      if (result.status === 401 || payload.error === 'workspace_changed')
        return loseSession()
      if (result.ok) {
        if (payload.record) accept([payload.record])
        updateQueue(queue.value.filter((entry) => entry !== sent))
        channel?.postMessage('changed')
        if (operation.change.kind === 'answer') void refresh()
      } else if (
        result.status === 409 &&
        payload.error === 'revision_conflict'
      ) {
        const current: LearningRecord | null = payload.current
        if (current) accept([current])
        if (operation.change.kind === 'position') {
          // A delayed navigation must never replace a newer device's location.
          updateQueue(queue.value.filter((entry) => keyOf(entry) !== key))
        } else {
          updateQueue(
            queue.value.map((entry) =>
              entry === sent ? { ...sent, conflict: true } : entry,
            ),
          )
        }
      } else if (
        result.status >= 400 &&
        result.status < 500 &&
        result.status !== 429
      ) {
        unavailable.value = true
      } else {
        throw new Error('Learning save unavailable.')
      }
      failures = 0
      retryAt = 0
      offline.value = false
    } catch {
      if (request.signal.aborted) return
      failures += 1
      retryAt =
        Date.now() + Math.min(30_000, 1_000 * 2 ** Math.min(failures, 5))
      offline.value = true
    } finally {
      writing = false
      schedule()
    }
  }

  function resolve(key: string, useLocal: boolean) {
    let revision = records.value[key]?.revision ?? 0
    const last = queue.value.filter((item) => keyOf(item) === key).at(-1)
    updateQueue(
      queue.value.flatMap((item) => {
        if (keyOf(item) !== key) return [item]
        if (!useLocal) return []
        if (item !== last && item.operation.change.kind !== 'answer') return []
        return [
          {
            operation: {
              id: crypto.randomUUID(),
              baseRevision: revision++,
              change: item.operation.change,
            },
            started: false,
            due: Date.now(),
          },
        ]
      }),
    )
    schedule()
  }

  function retry() {
    unavailable.value = false
    retryAt = 0
    void refresh()
    schedule()
  }

  async function importLegacy(changes: LearningChange[]) {
    if (!scope.value || importing.value || request.signal.aborted) return
    importing.value = true
    importStatus.value = '正在导入…'
    try {
      const result = await send({ action: 'import', changes })
      const payload = await result.json()
      if (request.signal.aborted) return
      if (result.status === 401 || payload.error === 'workspace_changed')
        return loseSession()
      if (!result.ok) throw new Error('Legacy import failed.')
      accept(payload.imported)
      importStatus.value = payload.imported.length
        ? `已导入 ${payload.imported.length} 项记录，已有云端记录已保留。`
        : '云端已有对应记录。'
      channel?.postMessage('changed')
      void refresh()
    } catch {
      if (!request.signal.aborted) importStatus.value = '导入未确认，请重试。'
    } finally {
      importing.value = false
    }
  }

  function recheckVisible() {
    if (document.visibilityState === 'visible') retry()
  }

  onMounted(() => {
    readRecovery()
    if (typeof BroadcastChannel === 'function') {
      channel = new BroadcastChannel(`inside-out-learning.${owner}`)
      channel.onmessage = () => void refresh()
    }
    document.addEventListener('visibilitychange', recheckVisible)
    window.addEventListener('online', retry)
    polling = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, 10_000)
    void refresh()
  })
  onUnmounted(() => {
    request.abort()
    clearTimeout(timer)
    clearInterval(polling)
    channel?.close()
    document.removeEventListener('visibilitychange', recheckVisible)
    window.removeEventListener('online', retry)
  })

  return {
    current,
    records,
    history,
    queue,
    ready,
    conflicts,
    offline,
    storageError,
    unavailable,
    validationError,
    importStatus,
    importing,
    set,
    resolve,
    retry,
    importLegacy,
    recovery,
    recoverDrafts,
  }
}

export type LearningSync = ReturnType<typeof useLearningSync>
