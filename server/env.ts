import { z } from 'zod'

const connectionString = z
  .string()
  .url()
  .refine((value) => {
    if (!URL.canParse(value)) return false
    const url = new URL(value)
    return (
      (url.protocol === 'postgresql:' || url.protocol === 'postgres:') &&
      /^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(url.hostname) &&
      url.username !== '' &&
      url.password !== '' &&
      url.pathname.length > 1 &&
      ['require', 'verify-full'].includes(url.searchParams.get('sslmode') ?? '')
    )
  })
const branchId = z.string().regex(/^br-[a-z0-9-]+$/)
const runtimeEnv = z.object({
  DATABASE_URL: connectionString,
  NEON_DEVELOPMENT_BRANCH_ID: branchId,
})
const operationsEnv = z.object({
  DATABASE_URL_DIRECT: connectionString.refine(
    (value) =>
      URL.canParse(value) &&
      !new URL(value).hostname.split('.')[0].endsWith('-pooler'),
  ),
  NEON_DEVELOPMENT_BRANCH_ID: branchId,
})

export function readRuntimeEnv(source: NodeJS.ProcessEnv) {
  const env = runtimeEnv.safeParse(source)
  if (!env.success)
    throw new Error('Missing or invalid server database environment.')
  return env.data
}

export function readOperationsEnv(source: NodeJS.ProcessEnv) {
  const env = operationsEnv.safeParse(source)
  if (!env.success)
    throw new Error(
      'Configure DATABASE_URL_DIRECT and NEON_DEVELOPMENT_BRANCH_ID for development.',
    )
  return env.data
}
