import { authProvider, localClientIpHeader } from './runtime.ts'
import { readAuthEnv } from '../env.ts'
import type { WorkspaceUser } from '../../shared/auth.ts'

const noStore = { 'Cache-Control': 'private, no-store' }
const mutations = new Set([
  '/api/auth/sign-up/email',
  '/api/auth/sign-in/email',
  '/api/auth/sign-out',
])
const publicErrors = new Set([
  'INVALID_EMAIL_OR_PASSWORD',
  'USER_ALREADY_EXISTS',
  'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL',
  'PASSWORD_TOO_SHORT',
  'PASSWORD_TOO_LONG',
])

function failure(error: string, status: number, extraHeaders?: HeadersInit) {
  const headers = new Headers(extraHeaders)
  headers.set('Cache-Control', noStore['Cache-Control'])
  return Response.json({ error }, { status, headers })
}

export function createAuthEndpoint(env: NodeJS.ProcessEnv) {
  const auth = authProvider(env)

  return async (request: Request) => {
    const path = new URL(request.url).pathname
    const identity = path === '/api/auth/me'
    if (!identity && !mutations.has(path)) return failure('not_found', 404)
    const method = identity ? 'GET' : 'POST'
    if (request.method !== method) {
      return failure('method_not_allowed', 405, { Allow: method })
    }

    try {
      if (identity) {
        const session = await (
          await auth()
        ).api.getSession({
          headers: request.headers,
        })
        if (!session) return failure('authentication_required', 401)
        const { id, name } = session.user
        return Response.json({ id, name } satisfies WorkspaceUser, {
          headers: noStore,
        })
      }

      const { BETTER_AUTH_URL } = readAuthEnv(env)
      if (
        request.headers.get('origin') !== BETTER_AUTH_URL ||
        request.headers.get('sec-fetch-site') === 'cross-site'
      ) {
        return failure('untrusted_origin', 403)
      }
      const contentType = request.headers.get('content-type')?.split(';')[0]
      if (contentType?.trim().toLowerCase() !== 'application/json') {
        return failure('unsupported_media_type', 415)
      }
      const ip =
        env.VERCEL === '1' ? 'x-vercel-forwarded-for' : localClientIpHeader
      if (!request.headers.get(ip)) return failure('auth_unavailable', 503)

      const result = await (await auth()).handler(request)
      if (result.ok) {
        const headers = new Headers(noStore)
        for (const cookie of result.headers.getSetCookie()) {
          headers.append('Set-Cookie', cookie)
        }
        // The browser only needs the cookie. Keep the session token out of JSON.
        return new Response(null, { status: 204, headers })
      }
      if (result.status === 429) {
        const retryAfter =
          result.headers.get('retry-after') ??
          result.headers.get('x-retry-after')
        return failure(
          'rate_limited',
          429,
          retryAfter ? { 'Retry-After': retryAfter } : undefined,
        )
      }
      if (result.status >= 500) return failure('auth_unavailable', 503)
      const body = await result.json().catch(() => null)
      const code = body?.code
      return failure(
        publicErrors.has(code) ? code : 'auth_rejected',
        result.status,
      )
    } catch {
      return failure('auth_unavailable', 503)
    }
  }
}
