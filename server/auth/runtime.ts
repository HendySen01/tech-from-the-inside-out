import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { betterAuth } from 'better-auth'
import { readAuthEnv } from '../env.ts'
import * as schema from '../db/auth-schema.ts'
import {
  transactionDatabaseProvider,
  type TransactionalDatabase,
} from '../db/transactional.ts'
import { authOptions } from './options.ts'

export const localClientIpHeader = 'x-inside-out-client-ip'

async function openAuth(
  env: NodeJS.ProcessEnv,
  database: () => Promise<TransactionalDatabase>,
) {
  const { BETTER_AUTH_URL, BETTER_AUTH_SECRET } = readAuthEnv(env)

  return betterAuth({
    ...authOptions,
    baseURL: BETTER_AUTH_URL,
    secret: BETTER_AUTH_SECRET,
    trustedOrigins: [BETTER_AUTH_URL],
    database: drizzleAdapter(await database(), {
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

export function authProvider(
  env: NodeJS.ProcessEnv,
  database = transactionDatabaseProvider(env),
) {
  let auth: ReturnType<typeof openAuth> | undefined
  return () =>
    (auth ??= openAuth(env, database).catch((error: unknown) => {
      auth = undefined
      throw error
    }))
}
