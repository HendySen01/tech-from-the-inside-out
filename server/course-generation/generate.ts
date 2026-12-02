import { randomUUID } from 'node:crypto'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { ZodError } from 'zod'
import type { GenerationLesson } from './catalog.ts'
import {
  applyOutput,
  buildPrompt,
  promptVersion,
  requireUnprotected,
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
  newRevision?: boolean
  requireConfiguredLab?: boolean
}

export function generateDraft({
  root,
  target,
  model,
  limits,
  signal,
  blockId,
  revision,
  newRevision,
  requireConfiguredLab,
}: Request) {
  return withGenerationLock(root, async () => {
    signal.throwIfAborted()
    const store = draftStore(root, target)
    const latest = store.latest()
    if (!blockId && latest && !newRevision)
      return { status: 'reused' as const, draft: latest }
    if (blockId && (!latest || latest.revision !== revision))
      throw new Error('单块再生成须指定当前草稿版本。请先校验最新版本。')
    if (latest?.revision === 99999) throw new Error('草稿版本已达本地上限。')
    requireUnprotected(latest, blockId)
    const prompt = buildPrompt(target, latest, blockId, requireConfiguredLab)
    return runGeneration({
      root,
      target,
      provider: model(latest),
      limits,
      signal,
      prompt,
      blockId,
      validate: (raw) => applyOutput(raw, target, latest, blockId),
      save(output, generation) {
        const draft: Draft = {
          ...output,
          schemaVersion: teachingSchemaVersion,
          status: 'draft',
          review: 'pending',
          origin: blockId ? latest?.origin : undefined,
          approvedBlocks: blockId ? latest?.approvedBlocks : undefined,
          course: 'javascript',
          createdAt: new Date().toISOString(),
          revision: (latest?.revision ?? 0) + 1,
          generation,
        }
        store.save(draft)
        return {
          value: {
            status: 'generated' as const,
            draft,
            jobId: generation.jobId,
          },
          draftRevision: draft.revision,
        }
      },
    })
  })
}

type UnitRequest<T, R> = Pick<
  Request,
  'root' | 'target' | 'limits' | 'signal' | 'blockId'
> & {
  provider: ModelProvider
  prompt: ReturnType<typeof buildPrompt>
  version?: string
  unit?: string
  runId?: string
  outputSchema?: Record<string, unknown>
  validate: (raw: string) => T
  save: (
    output: T,
    generation: Draft['generation'],
  ) => { value: R; draftRevision?: number }
}

export async function runGeneration<T, R>({
  root,
  target,
  limits,
  signal,
  blockId,
  provider,
  prompt,
  version = promptVersion,
  unit,
  runId,
  outputSchema,
  validate,
  save,
}: UnitRequest<T, R>): Promise<R> {
  if (
    Buffer.byteLength(prompt.system) + Buffer.byteLength(prompt.user) >
    maxPromptBytes
  )
    throw new Error('生成上下文超过大小上限。')
  const attempts: Attempt[] = []
  const jobId = randomUUID()
  const generation = {
    provider: provider.name,
    model: provider.model,
    promptVersion: version,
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
  let localError: string | undefined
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
        unit,
        runId,
        localError,
        ...generation,
        limits,
        requestOptions: provider.requestOptions,
        calls,
        estimatedUsd:
          calls !== attempts.length || estimates.includes(null)
            ? null
            : estimates.reduce<number>((sum, amount) => sum + (amount ?? 0), 0),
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
      const started = performance.now()
      let usage: Attempt['usage'] = null
      let responseDetails: Attempt['response']
      let rawText: string | undefined
      let errorBody: string | undefined
      let validation: Attempt['validation']
      let diagnostic: string | undefined
      const recordAttempt = (status: Attempt['status']) => {
        const archive = (suffix: string, text: string) => {
          const file = jobId + '.attempt-' + calls + suffix
          writeFileSync(join(jobs, file), text, {
            flag: 'wx',
            mode: 0o600,
          })
          return file
        }
        if (rawText !== undefined && responseDetails)
          responseDetails.rawFile = archive('.raw.txt', rawText)
        if (errorBody !== undefined && responseDetails)
          responseDetails.errorFile = archive('.error.txt', errorBody)
        attempts.push({
          status,
          usage,
          estimatedUsd: usage ? provider.estimate(usage) : null,
          elapsedMs: Math.round(performance.now() - started),
          validation,
          diagnostic,
          response: responseDetails,
        })
        persist('running')
      }
      let output: T
      try {
        const response = await provider.complete({
          ...prompt,
          maxTokens: limits.maxTokens,
          singleBlock: Boolean(blockId),
          outputSchema,
          signal: requestSignal,
          recordResponse: ({
            rawText: original,
            errorBody: rejection,
            ...details
          }) => {
            rawText = original
            errorBody = rejection
            responseDetails = details
          },
        })
        usage = response.usage
        if (!responseDetails && provider.name === 'mock') {
          responseDetails = {
            httpStatus: 200,
            model: provider.model,
            finishReason: 'mock',
          }
          rawText = response.text
        }
        requestSignal.throwIfAborted()
        if (Buffer.byteLength(response.text) > maxOutputBytes)
          throw new ModelError('oversized', usage)
        if (!response.text.trim()) throw new ModelError('blank', usage)
        try {
          output = validate(response.text)
          validation = 'passed'
        } catch (error) {
          validation =
            error instanceof SyntaxError
              ? 'json-error'
              : error instanceof ZodError
                ? 'schema-error'
                : 'rules-error'
          diagnostic =
            error instanceof ZodError
              ? error.issues
                  .slice(0, 8)
                  .map(({ path, code }) => path.join('.') + ': ' + code)
                  .join('\n')
              : error instanceof Error
                ? error.message.slice(0, 360)
                : undefined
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
        recordAttempt(status)
        if (index < limits.retries && retryable.has(status)) continue
        throw new ModelError(status)
      }
      recordAttempt('succeeded')
      signal.throwIfAborted()
      const result = save(output, generation)
      persist('succeeded', result.draftRevision)
      return result.value
    }
    throw new Error('生成重试已耗尽。')
  } catch (error) {
    if (!signal.aborted && !(error instanceof ModelError))
      localError = (error as NodeJS.ErrnoException).code ?? 'local-error'
    persist(signal.aborted ? 'cancelled' : 'failed')
    throw new Error(
      '课程生成任务 ' +
        jobId +
        ' 结束（' +
        (signal.aborted
          ? 'cancelled'
          : error instanceof ModelError
            ? error.status
            : (localError ?? 'local-error')) +
        '）。',
      { cause: error },
    )
  }
}
