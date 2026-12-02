import { randomUUID } from 'node:crypto'
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import type { GenerationLesson } from './catalog.ts'
import {
  applyOutput,
  buildPrompt,
  promptVersion,
  type Attempt,
  type Draft,
} from './protocol.ts'
import {
  ModelError,
  maxOutputBytes,
  maxPromptBytes,
  type ModelProvider,
  type readLimits,
} from './provider.ts'
import { draftStore, withGenerationLock } from './store.ts'
import { teachingSchemaVersion } from '../../shared/teaching/schema.ts'

const retryable = new Set([
  'timeout',
  'network',
  'rate-limit',
  'upstream',
  'blank',
])
type Request = {
  root: string
  target: GenerationLesson
  model: (prior?: Draft) => ModelProvider
  limits: ReturnType<typeof readLimits>
  signal: AbortSignal
  blockId?: string
  revision?: number
}

export function generateDraft({
  root,
  target,
  model,
  limits,
  signal,
  blockId,
  revision,
}: Request) {
  return withGenerationLock(root, async () => {
    signal.throwIfAborted()
    const store = draftStore(root, target)
    const latest = store.latest()
    if (!blockId && latest) return { status: 'reused' as const, draft: latest }
    if (blockId && (!latest || latest.revision !== revision))
      throw new Error('单块再生成须指定当前草稿版本。请先校验最新版本。')
    if (latest?.revision === 99999) throw new Error('草稿版本已达本地上限。')
    const prompt = buildPrompt(target, latest, blockId)
    if (
      Buffer.byteLength(prompt.system) + Buffer.byteLength(prompt.user) >
      maxPromptBytes
    )
      throw new Error('生成上下文超过大小上限。')
    const provider = model(latest)
    const attempts: Attempt[] = []
    const jobId = randomUUID()
    const generation = {
      provider: provider.name,
      model: provider.model,
      promptVersion,
      contextHash: prompt.contextHash,
      targetBlock: blockId ?? null,
      attempts,
      jobId,
    }
    const jobs = join(root, 'jobs')
    mkdirSync(jobs, { recursive: true })
    const jobPath = join(jobs, jobId + '.jsonl')
    const createdAt = new Date().toISOString()
    let calls = 0
    const persist = (
      status: 'running' | 'succeeded' | 'failed' | 'cancelled',
      draftRevision?: number,
    ) => {
      const estimates = attempts.map(({ estimatedUsd }) => estimatedUsd)
      appendFileSync(
        jobPath,
        JSON.stringify({
          createdAt,
          updatedAt: new Date().toISOString(),
          status,
          course: 'javascript',
          lesson: target.id,
          draftRevision,
          ...generation,
          calls,
          estimatedUsd:
            calls !== attempts.length || estimates.includes(null)
              ? null
              : estimates.reduce<number>(
                  (sum, amount) => sum + (amount ?? 0),
                  0,
                ),
        }) + '\n',
        { mode: 0o600 },
      )
    }
    persist('running')
    try {
      for (let index = 0; index <= limits.retries; index++) {
        if (index) await delay(350 * index, undefined, { signal })
        signal.throwIfAborted()
        calls += 1
        persist('running')
        const timeout = AbortSignal.timeout(limits.timeout)
        const requestSignal = AbortSignal.any([signal, timeout])
        let usage: Attempt['usage'] = null
        let output: ReturnType<typeof applyOutput>
        try {
          const response = await provider.complete({
            ...prompt,
            maxTokens: limits.maxTokens,
            signal: requestSignal,
          })
          usage = response.usage
          requestSignal.throwIfAborted()
          if (Buffer.byteLength(response.text) > maxOutputBytes)
            throw new ModelError('oversized', usage)
          if (!response.text.trim()) throw new ModelError('blank', usage)
          try {
            output = applyOutput(response.text, target, latest, blockId)
          } catch {
            throw new ModelError('invalid-output', usage)
          }
        } catch (error) {
          const status = signal.aborted
            ? 'cancelled'
            : timeout.aborted
              ? 'timeout'
              : error instanceof ModelError
                ? error.status
                : 'network'
          if (error instanceof ModelError) usage = error.usage
          attempts.push({
            status,
            usage,
            estimatedUsd: usage ? provider.estimate(usage) : null,
          })
          persist('running')
          if (index < limits.retries && retryable.has(status)) continue
          throw new ModelError(status)
        }
        attempts.push({
          status: 'succeeded',
          usage,
          estimatedUsd: usage ? provider.estimate(usage) : null,
        })
        persist('running')
        const draft: Draft = {
          ...output,
          schemaVersion: teachingSchemaVersion,
          status: 'draft',
          review: 'pending',
          course: 'javascript',
          createdAt,
          revision: (latest?.revision ?? 0) + 1,
          generation,
        }
        signal.throwIfAborted()
        store.save(draft)
        persist('succeeded', draft.revision)
        return { status: 'generated' as const, draft, jobId }
      }
      throw new Error('生成重试已耗尽。')
    } catch (error) {
      persist(signal.aborted ? 'cancelled' : 'failed')
      throw new Error(
        '课程生成任务 ' +
          jobId +
          ' 结束（' +
          (signal.aborted
            ? 'cancelled'
            : error instanceof ModelError
              ? error.status
              : 'local-error') +
          '）。',
        { cause: error },
      )
    }
  })
}
