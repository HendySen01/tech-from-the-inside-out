import { attachDatabasePool } from '@vercel/functions'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { readRuntimeEnv } from '../env.ts'
import * as authSchema from './auth-schema.ts'
import { assertDevelopment, identityQuery } from './identity.ts'

async function openDatabase(env: NodeJS.ProcessEnv) {
  const { DATABASE_URL, NEON_DEVELOPMENT_BRANCH_ID } = readRuntimeEnv(env)
  const connection = new URL(DATABASE_URL)
  connection.searchParams.set('sslmode', 'verify-full')
  const pool = new pg.Pool({
    connectionString: connection.toString(),
    max: 5,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 15_000,
    allowExitOnIdle: true,
  })
  pool.on('error', () => console.warn('An idle database connection failed.'))
  try {
    const { rows } = await pool.query(identityQuery)
    assertDevelopment(rows[0], NEON_DEVELOPMENT_BRANCH_ID, DATABASE_URL, true)
  } catch (error) {
    await pool.end()
    throw error
  }
  if (env.VERCEL === '1') attachDatabasePool(pool)
  return drizzle(pool, { schema: authSchema })
}

export type TransactionalDatabase = Awaited<ReturnType<typeof openDatabase>>
export type DatabaseTransaction = Parameters<
  Parameters<TransactionalDatabase['transaction']>[0]
>[0]

export function transactionDatabaseProvider(env: NodeJS.ProcessEnv) {
  let database: ReturnType<typeof openDatabase> | undefined
  return () =>
    (database ??= openDatabase(env).catch((error: unknown) => {
      database = undefined
      throw error
    }))
}
