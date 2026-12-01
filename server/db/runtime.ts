import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { readRuntimeEnv } from '../env.ts'
import { assertDevelopment, identityQuery } from './identity.ts'

async function openDatabase(env: NodeJS.ProcessEnv) {
  const { DATABASE_URL, NEON_DEVELOPMENT_BRANCH_ID } = readRuntimeEnv(env)
  const client = neon(DATABASE_URL)
  const rows = await client.query(identityQuery)
  assertDevelopment(rows[0], NEON_DEVELOPMENT_BRANCH_ID, DATABASE_URL)
  return drizzle(client)
}

export type Database = Awaited<ReturnType<typeof openDatabase>>

export function databaseProvider(env: NodeJS.ProcessEnv) {
  let database: ReturnType<typeof openDatabase> | undefined
  return () =>
    (database ??= openDatabase(env).catch((error: unknown) => {
      database = undefined
      throw error
    }))
}
