import type { Checkpoint } from './modular.ts'
import type { Draft } from './protocol.ts'
import type { Job } from './studio-history.ts'

export interface GenerationPersistence {
  latest(): Promise<Draft | undefined>
  save(draft: Draft): Promise<void>
  loadCheckpoint(id: string): Promise<Checkpoint | undefined>
  saveCheckpoint(checkpoint: Checkpoint): Promise<void>
  saveJob(job: Job, response?: { raw?: string; error?: string }): Promise<void>
}
