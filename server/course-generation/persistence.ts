import type { Checkpoint } from './modular.ts'
import type { Draft } from './protocol.ts'
import type { Job } from './studio-history.ts'

export const responseKinds = ['raw', 'error', 'envelope'] as const
export type ResponseKind = (typeof responseKinds)[number]
export type ResponseArchive = Partial<Record<ResponseKind, string>>

export interface GenerationPersistence {
  latest(): Promise<Draft | undefined>
  save(draft: Draft): Promise<void>
  loadCheckpoint(id: string): Promise<Checkpoint | undefined>
  saveCheckpoint(checkpoint: Checkpoint): Promise<void>
  saveJob(job: Job, response?: ResponseArchive): Promise<void>
}
