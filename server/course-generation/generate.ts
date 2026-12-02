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
import type { GenerationPersistence, ResponseArchive } from './persistence.ts'
import type { Job } from './studio-history.ts'
import type { StreamProgress } from './responses-stream.ts'
import type { Reference } from '../../shared/studio-references.ts'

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
  persistence?: GenerationPersistence
  onProgress?: (unit: string | undefined, progress: StreamProgress) => void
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
  persistence,
  onProgress,
}: Request) {
  const execute = async () => {
    signal.throwIfAborted()
    const store = persistence ?? draftStore(root, target)
    const latest = persistence
      ? await persistence.latest()
      : draftStore(root, target).latest()
    if (!blockId && latest && !newRevision)
      return { status: 'reused' as const, draft: latest }
    if (blockId && (!latest || latest.revision !== revision))
      throw new Error('单块再生成须指定当前草稿版本。请先校验最新版本。')
    if (latest?.revision === 99999) throw new Error('草稿版本已达本地上限。')
    requireUnprotected(latest, blockId)
    const prompt = buildPrompt(target, latest, blockId, requireConfiguredLab)
    return runGeneration({
      root,
      persistence,
      target,
      provider: model(latest),
      limits,
      signal,
      prompt,
      blockId,
      onProgress,
      validate: (raw) => applyOutput(raw, target, latest, blockId),
      async save(output, generation) {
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
          generation: {
            ...generation,
            ...(blockId &&
              latest?.generation.references && {
                references: latest.generation.references,
              }),
          },
        }
        await store.save(draft)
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
  }
  return persistence ? execute() : withGenerationLock(root, execute)
}

type UnitRequest<T, R> = Pick<
  Request,
  'root' | 'target' | 'limits' | 'signal' | 'blockId' | 'persistence'
> & {
  provider: ModelProvider
  prompt: ReturnType<typeof buildPrompt> & { prefixHash?: string }
  version?: string
  unit?: string
  runId?: string
  outputSchema?: Record<string, unknown>
  outputFormat?: 'text'
  onProgress?: (unit: string | undefined, progress: StreamProgress) => void
  references?: Reference[]
  prepareJson?: (raw: string) => {
    text: string
    format: NonNullable<Attempt['jsonFormat']>
  }
  validate: (raw: string) => T
  save: (
    output: T,
    generation: Draft['generation'],
  ) =>
    | { value: R; draftRevision?: number }
    | Promise<{ value: R; draftRevision?: number }>
}

export async function runGeneration<T, R>({
  root,
  persistence,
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
  outputFormat,
  onProgress,
  references,
  prepareJson,
  validate,
  save,
}: UnitRequest<T, R>): Promise<R> {
  const promptBytes =
    Buffer.byteLength(prompt.system) + Buffer.byteLength(prompt.user)
  if (promptBytes > maxPromptBytes) throw new Error('生成上下文超过大小上限。')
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
    ...(references?.length && { references }),
    ...(prompt.prefixHash && { prefixHash: prompt.prefixHash }),
  }
  const jobs = join(root, 'jobs')
  if (!persistence) mkdirSync(jobs, { recursive: true })
  const jobPath = join(jobs, jobId + '.jsonl')
  const createdAt = new Date().toISOString()
  let calls = 0
  let localError: string | undefined
  const persist = (
    status: 'running' | 'succeeded' | 'failed' | 'cancelled',
    draftRevision?: number,
    response?: ResponseArchive,
  ) => {
    const estimates = attempts.map(({ estimatedUsd }) => estimatedUsd)
    const receipt = {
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
      promptBytes,
      limits,
      requestOptions:
        outputFormat === 'text'
          ? { ...provider.requestOptions, text: { format: { type: 'text' } } }
          : provider.requestOptions,
      calls,
      estimatedUsd:
        calls !== attempts.length || estimates.includes(null)
          ? null
          : estimates.reduce<number>((sum, amount) => sum + (amount ?? 0), 0),
    } satisfies Job & { course: string }
    if (persistence) return persistence.saveJob(receipt, response)
    appendFileSync(jobPath, JSON.stringify(receipt) + '\n', { mode: 0o600 })
  }
  const initialWrite = persist('running')
  if (initialWrite) await initialWrite
  try {
    const retries =
      provider.name === 'deepseek' && provider.requestOptions?.stream
        ? 0
        : limits.retries
    for (let index = 0; index <= retries; index++) {
      if (index) await delay(350 * index, undefined, { signal })
      signal.throwIfAborted()
      calls += 1
      const attemptWrite = persist('running')
      if (attemptWrite) await attemptWrite
      const timeout = AbortSignal.timeout(limits.timeout)
      const requestSignal = AbortSignal.any([signal, timeout])
      const started = performance.now()
      onProgress?.(unit, { phase: 'connected', outputLength: 0 })
      let usage: Attempt['usage'] = null
      let responseDetails: Attempt['response']
      let rawText: string | undefined
      let errorBody: string | undefined
      let envelope: string | undefined
      let validation: Attempt['validation']
      let jsonFormat: Attempt['jsonFormat']
      let diagnostic: string | undefined
      const recordAttempt = async (status: Attempt['status']) => {
        const archive = (suffix: string, text: string) => {
          const file = jobId + '.attempt-' + calls + suffix
          if (!persistence)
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
        if (envelope !== undefined && responseDetails)
          responseDetails.envelopeFile = archive('.envelope.txt', envelope)
        attempts.push({
          status,
          usage,
          estimatedUsd:
            usage && !provider.estimateCny ? provider.estimate(usage) : null,
          ...(provider.estimateCny && {
            estimatedCny: usage ? provider.estimateCny(usage) : null,
          }),
          elapsedMs: Math.round(performance.now() - started),
          validation,
          jsonFormat,
          diagnostic,
          response: responseDetails,
        })
        await persist('running', undefined, {
          raw: rawText,
          error: errorBody,
          envelope,
        })
      }
      let output: T
      try {
        const response = await provider.complete({
          ...prompt,
          maxTokens: limits.maxTokens,
          singleBlock: Boolean(blockId),
          outputSchema,
          outputFormat,
          signal: requestSignal,
          onProgress: (progress) => onProgress?.(unit, progress),
          recordResponse: ({
            rawText: original,
            errorBody: rejection,
            envelope: fullResponse,
            ...details
          }) => {
            rawText = original
            errorBody = rejection
            envelope = fullResponse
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
          const prepared = prepareJson?.(response.text)
          jsonFormat = prepared?.format
          output = validate(prepared?.text ?? response.text)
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
        const totalTimeout =
          signal.aborted && signal.reason?.name === 'TimeoutError'
        const status = signal.aborted
          ? totalTimeout
            ? 'timeout'
            : 'cancelled'
          : timeout.aborted
            ? 'timeout'
            : error instanceof ModelError
              ? error.status
              : 'network'
        if (error instanceof ModelError) usage = error.usage
        if (responseDetails && (signal.aborted || timeout.aborted))
          responseDetails.interruption =
            totalTimeout || timeout.aborted ? 'total-timeout' : 'cancelled'
        await recordAttempt(status)
        if (index < retries && retryable.has(status)) continue
        throw new ModelError(status)
      }
      await recordAttempt('succeeded')
      signal.throwIfAborted()
      const result = await save(output, generation)
      await persist('succeeded', result.draftRevision)
      return result.value
    }
    throw new Error('生成重试已耗尽。')
  } catch (error) {
    const cancelled = signal.aborted && signal.reason?.name !== 'TimeoutError'
    if (!signal.aborted && !(error instanceof ModelError))
      localError = (error as NodeJS.ErrnoException).code ?? 'local-error'
    await persist(cancelled ? 'cancelled' : 'failed')
    throw new Error(
      '课程生成任务 ' +
        jobId +
        ' 结束（' +
        (cancelled
          ? 'cancelled'
          : signal.aborted
            ? 'timeout'
            : error instanceof ModelError
              ? error.status
              : (localError ?? 'local-error')) +
        '）。',
      { cause: error },
    )
  }
}
