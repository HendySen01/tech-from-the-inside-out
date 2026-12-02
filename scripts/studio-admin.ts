import { isDeepStrictEqual, parseArgs } from 'node:util'
import { resolve } from 'node:path'
import { and, eq } from 'drizzle-orm'
import { user } from '../server/db/auth-schema.ts'
import {
  studioCheckpoints,
  studioJobsTable,
  studioResponses,
  workspaceRoles,
} from '../server/db/studio-schema.ts'
import { transactionDatabaseProvider } from '../server/db/transactional.ts'
import { readOperationsEnv } from '../server/env.ts'
import {
  generationCatalog,
  studioTestLesson,
} from '../server/course-generation/catalog.ts'
import { loadCheckpoint } from '../server/course-generation/modular.ts'
import {
  draftStore,
  withGenerationLock,
} from '../server/course-generation/store.ts'
import {
  studioJobs,
  studioRaw,
  studioRuns,
} from '../server/course-generation/studio-history.ts'
import {
  studioStore,
  withStudioLock,
} from '../server/course-generation/studio-store.ts'

const {
  positionals: [action],
  values,
} = parseArgs({
  allowPositionals: true,
  options: {
    email: { type: 'string' },
    root: { type: 'string', default: '.cache/course-generation' },
  },
})
const equal = (left: unknown, right: unknown) => isDeepStrictEqual(left, right)
const conflict = (label: string) => {
  throw new Error(
    'Import conflict for ' + label + '. No existing data was changed.',
  )
}

async function run() {
  if (!['grant', 'revoke', 'import'].includes(action))
    throw new Error('Expected grant, revoke, or import.')
  if (!values.email)
    throw new Error('Specify an existing account with --email.')

  const operations = readOperationsEnv(process.env)
  const db = await transactionDatabaseProvider({
    ...process.env,
    DATABASE_URL: operations.DATABASE_URL_DIRECT,
  })()
  try {
    const [account] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, values.email.trim().toLowerCase()))
    if (!account)
      throw new Error('No existing account matches the specified email.')

    if (action === 'grant') {
      await db
        .insert(workspaceRoles)
        .values({ userId: account.id, role: 'author' })
        .onConflictDoNothing()
      console.log(
        'Author access is enabled for the specified account in Neon development.',
      )
      return
    }
    if (action === 'revoke') {
      await db
        .delete(workspaceRoles)
        .where(
          and(
            eq(workspaceRoles.userId, account.id),
            eq(workspaceRoles.role, 'author'),
          ),
        )
      console.log('Author grant removed, if present, in Neon development.')
      return
    }
    const root = resolve(values.root)
    const totals = await withGenerationLock(root, () =>
      withStudioLock(db, async (tx) => {
        const [membership] = await tx
          .select()
          .from(workspaceRoles)
          .where(eq(workspaceRoles.userId, account.id))
        if (!membership)
          throw new Error('The importing account needs an author grant.')
        const totals = { drafts: 0, jobs: 0, responses: 0, checkpoints: 0 }
        for (const target of [...generationCatalog, studioTestLesson]) {
          const lesson = target.id
          const local = draftStore(root, target)
          const store = studioStore(tx, target, account.id, 'import')
          for (const revision of local.revisions().reverse()) {
            const content = local.load(revision)
            const existing = await store.read(revision)
            if (existing) {
              if (!equal(existing.content, content))
                conflict(lesson + ' v' + revision)
            } else {
              await store.writeDraft(tx, content)
              totals.drafts++
            }
          }
          for (const receipt of studioJobs(root, lesson)) {
            const id = receipt.jobId
            const [existing] = await tx
              .select()
              .from(studioJobsTable)
              .where(eq(studioJobsTable.id, id))
            if (existing) {
              if (
                existing.lesson !== lesson ||
                !equal(existing.receipt, receipt)
              )
                conflict(id)
            } else {
              await tx.insert(studioJobsTable).values({
                id,
                lesson,
                receipt,
                updatedAt: new Date(receipt.updatedAt),
              })
              totals.jobs++
            }
            for (const [attempt] of receipt.attempts.entries()) {
              for (const kind of ['raw', 'error'] as const) {
                const body = studioRaw(
                  root,
                  lesson,
                  id,
                  attempt,
                  kind === 'error',
                )
                if (body === undefined) continue
                const [saved] = await tx
                  .select()
                  .from(studioResponses)
                  .where(
                    and(
                      eq(studioResponses.jobId, id),
                      eq(studioResponses.attempt, attempt),
                      eq(studioResponses.kind, kind),
                    ),
                  )
                if (saved) {
                  if (saved.body !== body)
                    conflict(id + ' ' + kind + ' #' + attempt)
                } else {
                  await tx
                    .insert(studioResponses)
                    .values({ jobId: id, attempt, kind, body })
                  totals.responses++
                }
              }
            }
          }
          for (const { id } of studioRuns(root, lesson)) {
            const checkpoint = loadCheckpoint(root, id)
            const [existing] = await tx
              .select()
              .from(studioCheckpoints)
              .where(eq(studioCheckpoints.id, id))
            if (existing) {
              if (
                existing.lesson !== lesson ||
                !equal(existing.checkpoint, checkpoint)
              )
                conflict(id)
            } else {
              await tx
                .insert(studioCheckpoints)
                .values({ id, lesson, checkpoint })
              totals.checkpoints++
            }
          }
        }
        return totals
      }),
    )
    console.log('Imported new records into Neon development:', totals)
  } finally {
    await db.$client.end()
  }
}

try {
  await run()
} catch (error) {
  console.error(
    error instanceof Error &&
      error.constructor === Error &&
      !(error as NodeJS.ErrnoException).code
      ? error.message
      : 'Studio administration failed. Verify the Neon development configuration and local archive.',
  )
  process.exitCode = 1
}
