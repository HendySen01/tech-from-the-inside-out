import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { attachDatabasePool } from '@vercel/functions'
import { betterAuth } from 'better-auth'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import { readAuthEnv, readRuntimeEnv } from '../env.ts'
import * as schema from '../db/auth-schema.ts'
import { assertDevelopment, identityQuery } from '../db/identity.ts'
import { authOptions } from './options.ts'

export const localClientIpHeader = 'x-inside-out-client-ip'

async function openAuth(env: NodeJS.ProcessEnv) {
  const { BETTER_AUTH_URL, BETTER_AUTH_SECRET } = readAuthEnv(env)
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
  pool.on('error', () =>
    console.warn('An idle auth database connection failed.'),
  )
  try {
    const { rows } = await pool.query(identityQuery)
    assertDevelopment(rows[0], NEON_DEVELOPMENT_BRANCH_ID, DATABASE_URL, true)
  } catch (error) {
    await pool.end()
    throw error
  }
  if (env.VERCEL === '1') attachDatabasePool(pool)

  return betterAuth({
    ...authOptions,
    baseURL: BETTER_AUTH_URL,
    secret: BETTER_AUTH_SECRET,
    trustedOrigins: [BETTER_AUTH_URL],
    database: drizzleAdapter(drizzle(pool, { schema }), {
      provider: 'pg',
      schema,
      transaction: true,
    }),
    advanced: {
      useSecureCookies: BETTER_AUTH_URL.startsWith('https:'),
      cookiePrefix: 'inside-out',
      ipAddress: {
        ipAddressHeaders: [
          env.VERCEL === '1' ? 'x-vercel-forwarded-for' : localClientIpHeader,
        ],
      },
    },
    logger: { disabled: true },
  })
}

export function authProvider(env: NodeJS.ProcessEnv) {
  let auth: ReturnType<typeof openAuth> | undefined
  return () =>
    (auth ??= openAuth(env).catch((error: unknown) => {
      auth = undefined
      throw error
    }))
}
