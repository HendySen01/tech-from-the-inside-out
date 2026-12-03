import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import type { Attempt } from './protocol.ts'
import { loadCheckpoint } from './modular.ts'
import type { ResponseKind } from './persistence.ts'
import type { Reference } from '../../shared/studio-references.ts'
import type { Phase } from './studio-store.ts'

const receiptName = /^[0-9a-f-]{36}\.jsonl$/
export type Job = {
  jobId: string
  lesson: string
  status: 'running' | 'succeeded' | 'failed' | 'cancelled'
  unit?: string
  localError?: string
  runId?: string
  targetBlock?: string | null
  provider: string
  model: string
  promptVersion?: string
  createdAt: string
  updatedAt: string
  draftRevision?: number
  calls: number
  estimatedUsd: number | null
  attempts: Attempt[]
  limits?: Record<string, unknown>
  requestOptions?: Record<string, unknown>
  references?: Reference[]
  contextHash?: string
  prefixHash?: string
  promptBytes?: number
}

export function productionStatus(
  phase: Phase | undefined,
  run:
    | { complete: boolean; hasParts: boolean; assemblyFailed: boolean }
    | undefined,
  job: Job['status'] | undefined,
  active: boolean,
  builtIn: boolean,
) {
  if (phase === 'published' || (!phase && builtIn && !run)) return '已发布'
  if (phase === 'reviewed' || phase === 'archived') return '已审核'
  if (phase === 'pending_review') return '待审核'
  if (job === 'running' && active) return '制作中'
  if (run?.assemblyFailed) return '生成失败'
  if (run?.complete) return '待组装'
  if (job === 'failed' || job === 'running') return '生成失败'
  if (run?.hasParts) return '制作中'
  return phase === 'draft' ? '待审核' : '尚未制作'
}

const files = (directory: string) =>
  existsSync(directory) ? readdirSync(directory) : []

export function studioJobs(root: string, lesson: string) {
  const directory = join(root, 'jobs')
  return files(directory)
    .filter((name) => receiptName.test(name))
    .flatMap((name) => {
      // Ignore a partial final line if a terminated process interrupted an append.
      const complete = readFileSync(join(directory, name), 'utf8')
        .split('\n')
        .slice(0, -1)
        .at(-1)
      if (!complete) return []
      const job = JSON.parse(complete) as Job
      return job.lesson === lesson ? [job] : []
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function studioRuns(root: string, lesson: string) {
  return files(join(root, 'modular'))
    .flatMap((name) => {
      const id = z
        .uuid()
        .safeParse(name.endsWith('.json') ? name.slice(0, -5) : '')
      if (!id.success) return []
      const run = loadCheckpoint(root, id.data)
      if (run.lesson !== lesson) return []
      return [summarizeRun(run)]
    })
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
}

export function summarizeRun({
  parts,
  receipts,
  bodyEdit,
  ...metadata
}: ReturnType<typeof loadCheckpoint>) {
  return {
    ...metadata,
    hasBodyEdit: Boolean(bodyEdit),
    provider: metadata.provider ?? receipts.plan?.provider,
    completed: Object.keys(parts),
    jobs: Object.fromEntries(
      Object.entries(receipts).map(([unit, receipt]) => [unit, receipt.jobId]),
    ),
  }
}

export function studioRaw(
  root: string,
  lesson: string,
  id: string,
  index: number,
  kind: ResponseKind,
) {
  const job = studioJobs(root, lesson).find((job) => job.jobId === id)
  const details = job?.attempts[index]?.response
  const file = details?.[`${kind}File`]
  const suffix = `.${kind}.txt`
  if (!file || file !== id + '.attempt-' + (index + 1) + suffix) return
  return readFileSync(join(root, 'jobs', file), 'utf8')
}
