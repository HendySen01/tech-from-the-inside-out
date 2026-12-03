import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { type GenerationLesson } from './catalog.ts'
import { runGeneration } from './generate.ts'
import {
  assembleOutput,
  requireUnprotected,
  type ModelDraft,
} from './protocol.ts'
import { draftStore, withGenerationLock, writeJson } from './store.ts'
import {
  assembledParts,
  hybridModularVersion,
  streamingModularVersion,
  modularPrompt,
  modularVersion,
  prepareModuleJson,
  units,
  validateUnit,
  type ModelUnit,
  type Plan,
  type Parts,
  type Unit,
} from './modular-protocol.ts'
import type { Evidence } from '../../shared/studio-references.ts'
import type { StreamProgress } from './responses-stream.ts'
import type { ModelProvider, readLimits } from './provider.ts'
import type { GenerationPersistence } from './persistence.ts'

export type Checkpoint = {
  id: string
  lesson: string
  createdAt: string
  compact: boolean
  provider?: ModelProvider['name']
  baseRevision: number
  assembledRevision?: number
  parts: Parts
  bodyEdit?: Parts['body']
  receipts: Partial<Record<Unit, ModelDraft['generation']>>
  assemblyError?: string
  planRevision?: { original: Plan; editedAt: string; changes: string[] }
  unitCorrections?: Partial<
    Record<
      Unit,
      {
        sourceJob: string
        editedAt: string
        changes: string[]
        method?: 'deterministic-revalidation'
      }
    >
  >
}

function pathFor(root: string, id: string) {
  return join(root, 'modular', z.uuid().parse(id) + '.json')
}
export function loadCheckpoint(root: string, id: string): Checkpoint {
  return JSON.parse(readFileSync(pathFor(root, id), 'utf8'))
}

export function generateModular({
  root,
  target,
  limits,
  signal,
  provider,
  providerName,
  stageTokens,
  runId,
  only,
  compact = false,
  persistence,
  hybrid = false,
  evidence,
  onProgress,
  assembleOnly = false,
  assembleWhenComplete = true,
}: {
  root: string
  target: GenerationLesson
  limits: ReturnType<typeof readLimits>
  signal: AbortSignal
  provider: (unit: ModelUnit) => ModelProvider
  providerName?: ModelProvider['name']
  stageTokens?: Partial<Record<Unit, { maxTokens?: number }>>
  runId?: string
  only?: Unit
  compact?: boolean
  persistence?: GenerationPersistence
  hybrid?: boolean
  evidence?: Evidence[]
  onProgress?: (unit: string | undefined, progress: StreamProgress) => void
  assembleOnly?: boolean
  assembleWhenComplete?: boolean
}) {
  const execute = async () => {
    const store = persistence ?? draftStore(root, target)
    const latest = await store.latest()
    requireUnprotected(latest)
    const revision = latest?.revision ?? 0
    if (revision === 99999) throw new Error('草稿版本已达本地上限。')
    const checkpoint = runId
      ? persistence
        ? await persistence.loadCheckpoint(runId)
        : loadCheckpoint(root, runId)
      : {
          id: randomUUID(),
          lesson: target.id,
          createdAt: new Date().toISOString(),
          compact,
          provider: providerName,
          baseRevision: revision,
          parts: {} as Parts,
          receipts: {} as Checkpoint['receipts'],
        }
    if (!checkpoint || checkpoint.lesson !== target.id)
      throw new Error('生成检查点归属其他课节。')
    if (
      latest?.modularRun === checkpoint.id &&
      checkpoint.baseRevision === revision - 1
    ) {
      // The draft rename can succeed before the final checkpoint rename.
      checkpoint.assembledRevision = revision
      checkpoint.baseRevision = revision
    }
    if (checkpoint.baseRevision !== revision)
      throw new Error('草稿已有新版本，请为最新版本开启新的模块任务。')
    if (only && !checkpoint.parts.plan && only !== 'plan')
      throw new Error('请先生成教学规划。')
    if (only === 'body' && checkpoint.bodyEdit)
      throw new Error('此正文已有作者修订。请编辑现有正文，或开启新任务。')

    if (!persistence) mkdirSync(join(root, 'modular'), { recursive: true })
    const save = () =>
      persistence
        ? persistence.saveCheckpoint(checkpoint)
        : writeJson(pathFor(root, checkpoint.id), checkpoint)
    if (checkpoint.assembledRevision && !only) {
      await save()
      return { checkpoint, draft: latest }
    }

    const pipeline: readonly ModelUnit[] = assembleOnly
      ? []
      : only
        ? [only]
        : checkpoint.compact && !checkpoint.parts.body && !checkpoint.parts.lab
          ? ['plan', 'body-and-lab', 'assessment']
          : units
    // Continue from disk after a failed attempt. An explicit rerun retains the
    // previous successful checkpoint until the replacement itself validates.
    await save()
    for (const unit of pipeline) {
      if (!only && unit !== 'body-and-lab' && checkpoint.parts[unit]) continue
      const planning = checkpoint.parts.plan
      const { prompt, outputSchema } = modularPrompt(
        target,
        unit,
        planning,
        hybrid,
        evidence,
        providerName === 'deepseek',
      )
      await runGeneration({
        root,
        persistence,
        target,
        limits: {
          ...limits,
          maxTokens:
            (unit === 'body-and-lab'
              ? undefined
              : stageTokens?.[unit]?.maxTokens) ?? limits.maxTokens,
        },
        signal,
        provider: provider(unit),
        runId: checkpoint.id,
        unit,
        version: evidence
          ? streamingModularVersion
          : hybrid
            ? hybridModularVersion
            : modularVersion,
        prompt,
        onProgress,
        references: evidence?.map(
          ({ id, url, title, fingerprint, fetchedAt, provider }) => ({
            id,
            url,
            title,
            fingerprint,
            fetchedAt,
            provider,
          }),
        ),
        outputSchema,
        outputFormat: hybrid && unit === 'body' ? 'text' : undefined,
        prepareJson: hybrid && unit === 'body' ? undefined : prepareModuleJson,
        validate: (raw) =>
          validateUnit(
            raw,
            unit,
            target,
            planning,
            hybrid,
            Boolean(evidence),
            providerName === 'deepseek',
          ),
        async save(output, receipt) {
          if (output.plan && !isDeepStrictEqual(output.plan, planning)) {
            if (
              evidence &&
              (checkpoint.parts.body ||
                checkpoint.parts.lab ||
                checkpoint.parts.assessment)
            )
              throw new Error(
                '已有通过校验的后续模块。请新建任务以采用不同规划。',
              )
            checkpoint.parts = {}
            checkpoint.receipts = {}
            checkpoint.planRevision = undefined
            checkpoint.unitCorrections = undefined
            checkpoint.bodyEdit = undefined
          }
          checkpoint.assembledRevision = undefined
          checkpoint.assemblyError = undefined
          Object.assign(checkpoint.parts, output)
          for (const key of units) {
            if (!output[key]) continue
            checkpoint.receipts[key] = receipt
            if (key !== 'plan' && checkpoint.unitCorrections)
              delete checkpoint.unitCorrections[key]
          }
          await save()
          return { value: undefined }
        },
      })
    }
    const { plan, lab, assessment } = checkpoint.parts
    const body = checkpoint.bodyEdit ?? checkpoint.parts.body
    if (!plan || !body || !lab || !assessment) {
      if (assembleOnly) throw new Error('请先完成全部生成阶段。')
      return { checkpoint }
    }
    if (!assembleWhenComplete) return { checkpoint }
    const generation = checkpoint.receipts.assessment
    if (!generation) throw new Error('缺少测评生成回执。')
    const references = [
      ...new Map(
        units.flatMap((key) =>
          (checkpoint.receipts[key]?.references ?? []).map(
            (source) => [source.id, source] as const,
          ),
        ),
      ).values(),
    ]
    try {
      const corrections = Object.values(checkpoint.unitCorrections ?? {})
      const draft: ModelDraft = {
        ...assembleOutput(
          assembledParts({ plan, body, lab, assessment }, target),
          target,
          revision + 1,
          latest,
        ),
        schemaVersion: 1,
        status: 'draft',
        review: 'pending',
        course: 'javascript',
        createdAt: new Date().toISOString(),
        revision: revision + 1,
        modularRun: checkpoint.id,
        generation: { ...generation, ...(references.length && { references }) },
        ...((corrections.length || checkpoint.bodyEdit) && {
          origin:
            !checkpoint.bodyEdit &&
            corrections.every(
              ({ method }) => method === 'deterministic-revalidation',
            )
              ? 'deterministic-revalidation'
              : 'author-edit',
        }),
      }
      await store.save(draft)
      checkpoint.assembledRevision = draft.revision
      checkpoint.baseRevision = draft.revision
      await save()
      return { checkpoint, draft }
    } catch (error) {
      checkpoint.assemblyError =
        error instanceof Error ? error.message : '组装失败。'
      await save()
      throw error
    }
  }
  return persistence ? execute() : withGenerationLock(root, execute)
}
