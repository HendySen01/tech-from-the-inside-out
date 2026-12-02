import { and, desc, eq, sql } from 'drizzle-orm'
import type {
  DatabaseTransaction,
  TransactionalDatabase,
} from '../db/transactional.ts'
import {
  studioCheckpoints,
  studioDrafts,
  studioEvents,
  studioJobsTable,
  studioResponses,
} from '../db/studio-schema.ts'
import type { GenerationLesson } from './catalog.ts'
import {
  responseKinds,
  type GenerationPersistence,
  type ResponseKind,
} from './persistence.ts'
import { draftSchema, validateGenerated, type Draft } from './protocol.ts'
import { summarizeRun } from './studio-history.ts'

type Writer = TransactionalDatabase | DatabaseTransaction
export type Phase = typeof studioDrafts.$inferSelect.phase
export class StudioConflict extends Error {}

async function acquireStudioLock(tx: DatabaseTransaction) {
  const { rows } = await tx.execute<{ locked: boolean }>(
    sql`select pg_try_advisory_xact_lock(2102041610, 3) as locked`,
  )
  return rows[0]?.locked === true
}

export function withStudioLock<T>(
  db: TransactionalDatabase,
  run: (tx: DatabaseTransaction) => Promise<T>,
) {
  return db.transaction(async (tx) => {
    if (!(await acquireStudioLock(tx)))
      throw new StudioConflict('已有工作台写入任务正在运行。')
    return run(tx)
  })
}

export function studioBusy(db: TransactionalDatabase) {
  return db.transaction(async (tx) => !(await acquireStudioLock(tx)))
}

export function studioStore(
  db: Writer,
  target: GenerationLesson,
  actor: string,
  action: string,
  block?: string,
) {
  const lesson = target.id
  const byLesson = eq(studioDrafts.lesson, lesson)
  const revisions = () =>
    db
      .select({ revision: studioDrafts.revision, phase: studioDrafts.phase })
      .from(studioDrafts)
      .where(byLesson)
      .orderBy(desc(studioDrafts.revision))
  const read = async (revision?: number) => {
    const [row] = await db
      .select()
      .from(studioDrafts)
      .where(
        and(
          byLesson,
          revision === undefined
            ? undefined
            : eq(studioDrafts.revision, revision),
        ),
      )
      .orderBy(desc(studioDrafts.revision))
      .limit(1)
    return row
  }
  const writeDraft = async (tx: Writer, input: Draft) => {
    const content = draftSchema.parse(input)
    validateGenerated(content, target, content.revision)
    if (Buffer.byteLength(JSON.stringify(content)) > 256_000)
      throw new Error('草稿超过大小上限。')
    await tx
      .insert(studioDrafts)
      .values({ lesson, revision: content.revision, content })
    await tx
      .insert(studioEvents)
      .values({ lesson, revision: content.revision, actor, action, block })
  }
  const persistence: GenerationPersistence = {
    async latest() {
      return (await read())?.content
    },
    async save(content) {
      await db.transaction((tx) => writeDraft(tx, content))
    },
    async loadCheckpoint(id) {
      const [row] = await db
        .select({ checkpoint: studioCheckpoints.checkpoint })
        .from(studioCheckpoints)
        .where(
          and(
            eq(studioCheckpoints.id, id),
            eq(studioCheckpoints.lesson, lesson),
          ),
        )
      return row?.checkpoint
    },
    async saveCheckpoint(checkpoint) {
      await db
        .insert(studioCheckpoints)
        .values({ lesson, id: checkpoint.id, checkpoint })
        .onConflictDoUpdate({
          target: studioCheckpoints.id,
          set: { checkpoint },
          setWhere: eq(studioCheckpoints.lesson, lesson),
        })
    },
    async saveJob(receipt, response) {
      await db.transaction(async (tx) => {
        const updatedAt = new Date(receipt.updatedAt)
        await tx
          .insert(studioJobsTable)
          .values({ lesson, id: receipt.jobId, updatedAt, receipt })
          .onConflictDoUpdate({
            target: studioJobsTable.id,
            set: { updatedAt, receipt },
            setWhere: eq(studioJobsTable.lesson, lesson),
          })
        for (const kind of responseKinds) {
          const body = response?.[kind]
          if (body !== undefined)
            await tx.insert(studioResponses).values({
              jobId: receipt.jobId,
              attempt: receipt.attempts.length - 1,
              kind,
              body,
            })
        }
      })
    },
  }
  return {
    ...persistence,
    read,
    revisions,
    writeDraft,
    async trialJobs(trial: string) {
      return (
        await db
          .select({ receipt: studioJobsTable.receipt })
          .from(studioJobsTable)
          .where(
            and(
              eq(studioJobsTable.lesson, lesson),
              sql`${studioJobsTable.receipt}->'requestOptions'->>'trial' = ${trial}`,
            ),
          )
          .orderBy(studioJobsTable.updatedAt)
      ).map(({ receipt }) => receipt)
    },
    async jobs() {
      return (
        await db
          .select({ receipt: studioJobsTable.receipt })
          .from(studioJobsTable)
          .where(eq(studioJobsTable.lesson, lesson))
          .orderBy(desc(studioJobsTable.updatedAt))
          .limit(200)
      ).map(({ receipt }) => receipt)
    },
    async runs() {
      return (
        await db
          .select({ checkpoint: studioCheckpoints.checkpoint })
          .from(studioCheckpoints)
          .where(eq(studioCheckpoints.lesson, lesson))
      )
        .map(({ checkpoint }) => summarizeRun(checkpoint))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },
    async raw(id: string, attempt: number, kind: ResponseKind) {
      const [row] = await db
        .select({ raw: studioResponses.body, receipt: studioJobsTable.receipt })
        .from(studioResponses)
        .innerJoin(
          studioJobsTable,
          eq(studioJobsTable.id, studioResponses.jobId),
        )
        .where(
          and(
            eq(studioJobsTable.lesson, lesson),
            eq(studioResponses.jobId, id),
            eq(studioResponses.attempt, attempt),
            eq(studioResponses.kind, kind),
          ),
        )
      return row
    },
  }
}
