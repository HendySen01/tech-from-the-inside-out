import { fileURLToPath } from 'node:url'
import { Client } from '@neondatabase/serverless'
import { and, eq, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { migrate } from 'drizzle-orm/neon-serverless/migrator'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { readOperationsEnv } from '../server/env.ts'
import {
  assertDevelopment,
  identityQuery,
  WrongDatabaseTarget,
} from '../server/db/identity.ts'
import {
  courses,
  courseVersions,
  courseModules,
  courseLessons,
} from '../server/db/schema.ts'
import { javascript, javascriptStorageOrder } from '../shared/javascript.ts'

const migrationsFolder = fileURLToPath(new URL('../drizzle/', import.meta.url))
const migrationConfig = { migrationsFolder }

async function run() {
  const action = process.argv[2]
  if (action !== 'status' && action !== 'migrate' && action !== 'seed') {
    throw new Error('Expected status, migrate, or seed.')
  }
  const { DATABASE_URL_DIRECT, NEON_DEVELOPMENT_BRANCH_ID } = readOperationsEnv(
    process.env,
  )
  const client = new Client({
    connectionString: DATABASE_URL_DIRECT,
    connectionTimeoutMillis: 15_000,
  })
  let connected = false
  try {
    await client.connect()
    connected = true
    const { rows } = await client.query(identityQuery)
    assertDevelopment(
      rows[0],
      NEON_DEVELOPMENT_BRANCH_ID,
      DATABASE_URL_DIRECT,
      action !== 'status',
    )
    console.log('Verified Neon development branch and endpoint.')
    const db = drizzle(client)

    if (action === 'status') {
      const {
        rows: [state],
      } = await db.execute<{ journal: string | null }>(
        sql`select to_regclass('drizzle.__drizzle_migrations') as journal`,
      )
      const hashes = state?.journal
        ? (
            await db.execute<{ hash: string }>(
              sql`select hash from drizzle.__drizzle_migrations`,
            )
          ).rows
        : []
      const local = readMigrationFiles(migrationConfig)
      const pending = local.filter(
        ({ hash }) => !hashes.some((row) => row.hash === hash),
      )
      const unknown = hashes.filter(
        ({ hash }) => !local.some((file) => file.hash === hash),
      )
      console.log(
        `Migrations: ${hashes.length} applied, ${pending.length} pending, ${unknown.length} unrecognized.`,
      )
      if (unknown.length) process.exitCode = 1
      return
    }

    // Use one verified connection. Closing the session also releases the lock.
    await db.execute(sql`select pg_advisory_lock(2102041610, 1)`)
    if (action === 'migrate') {
      await migrate(db, migrationConfig)
      console.log('Drizzle migrations applied.')
      return
    }

    const inserted = await db.transaction(async (tx) => {
      await tx
        .insert(courses)
        .values({
          slug: javascript.slug,
          title: javascript.title,
          description: javascript.description,
        })
        .onConflictDoNothing({ target: courses.slug })
      const [course] = await tx
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.slug, javascript.slug))

      await tx
        .insert(courseVersions)
        .values({
          courseId: course.id,
          version: javascript.version,
          publishedAt: new Date(),
        })
        .onConflictDoNothing({
          target: [courseVersions.courseId, courseVersions.version],
        })
      const [version] = await tx
        .select({
          id: courseVersions.id,
          publishedAt: courseVersions.publishedAt,
        })
        .from(courseVersions)
        .where(
          and(
            eq(courseVersions.courseId, course.id),
            eq(courseVersions.version, javascript.version),
          ),
        )
      if (!version.publishedAt)
        throw new Error('The target course version is unpublished.')

      await tx
        .insert(courseModules)
        .values({
          ...javascript.module,
          courseVersionId: version.id,
          position: 0,
        })
        .onConflictDoNothing({
          target: [courseModules.courseVersionId, courseModules.slug],
        })
      const [module] = await tx
        .select({ id: courseModules.id })
        .from(courseModules)
        .where(
          and(
            eq(courseModules.courseVersionId, version.id),
            eq(courseModules.slug, javascript.module.slug),
          ),
        )
      const added = await tx
        .insert(courseLessons)
        .values(
          javascriptStorageOrder.map((id, position) => {
            const lesson = javascript.lessons.find((item) => item.id === id)!
            return {
              moduleId: module.id,
              slug: lesson.id,
              title: lesson.title,
              description: lesson.description,
              position,
              durationMinutes: lesson.durationMinutes,
            }
          }),
        )
        .onConflictDoNothing({
          target: [courseLessons.moduleId, courseLessons.slug],
        })
        .returning({ slug: courseLessons.slug })
      const ordered = await tx
        .select({ slug: courseLessons.slug, position: courseLessons.position })
        .from(courseLessons)
        .where(eq(courseLessons.moduleId, module.id))
      if (
        !javascriptStorageOrder.every((id, position) =>
          ordered.some(
            ({ slug, position: stored }) => id === slug && position === stored,
          ),
        )
      )
        throw new Error(
          'The target lesson order differs from the published curriculum.',
        )
      return added.length
    })
    console.log(
      inserted
        ? `Added ${inserted} JavaScript v${javascript.version} lessons.`
        : `JavaScript v${javascript.version} already has ${javascript.lessons.length} lessons. No data changed.`,
    )
  } finally {
    if (connected) await client.end()
  }
}

try {
  await run()
} catch (error) {
  if (error instanceof WrongDatabaseTarget) {
    console.error(error.message)
  } else {
    console.error(
      'Database operation failed. Check the local development settings, connection, and migration status.',
    )
  }
  process.exitCode = 1
}
