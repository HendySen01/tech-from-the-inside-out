import { beforeEach, expect, test, vi } from 'vitest'
import { createAuthEndpoint } from '../server/auth/http.ts'
import { workspaceReturnTo } from '../src/auth/session.ts'

const mockAuth = vi.hoisted(() => ({
  getSession: vi.fn(),
  handler: vi.fn(),
}))
vi.mock('../server/auth/runtime.ts', () => ({
  authProvider: () => () =>
    Promise.resolve({
      api: { getSession: mockAuth.getSession },
      handler: mockAuth.handler,
    }),
  localClientIpHeader: 'x-inside-out-client-ip',
}))

const origin = 'http://localhost:5173'
const handle = createAuthEndpoint(
  {
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: 'automated-test-fixture-never-used-for-sessions',
  },
  undefined,
  async () => false,
)

function post(path: string, headers: HeadersInit = {}) {
  return new Request(origin + '/api/auth/' + path, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      'x-inside-out-client-ip': '127.0.0.1',
      ...headers,
    },
    body: '{}',
  })
}

beforeEach(() => {
  mockAuth.getSession.mockReset()
  mockAuth.handler.mockReset()
})

test('requires a server session and only returns the session owner', async () => {
  const request = new Request(origin + '/api/auth/me?userId=somebody-else', {
    headers: { 'x-user-id': 'somebody-else' },
  })
  mockAuth.getSession.mockResolvedValueOnce(null)
  expect((await handle(request)).status).toBe(401)
  mockAuth.getSession.mockResolvedValueOnce({
    user: { id: 'owner', name: 'Owner', email: 'unused@example.test' },
    session: { token: 'test-session-token' },
  })
  const response = await handle(request)
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  expect(await response.json()).toEqual({
    id: 'owner',
    name: 'Owner',
    canAuthor: false,
  })
})

test('rejects unsafe origins and methods before invoking Better Auth', async () => {
  expect(
    (await handle(post('sign-up/email', { Origin: 'https://other.example' })))
      .status,
  ).toBe(403)
  expect(
    (await handle(post('sign-out', { 'Sec-Fetch-Site': 'cross-site' }))).status,
  ).toBe(403)
  expect(
    (
      await handle(
        post('sign-in/email', {
          'Content-Type': 'application/x-www-form-urlencoded',
        }),
      )
    ).status,
  ).toBe(415)
  expect((await handle(post('get-session'))).status).toBe(404)
  expect(
    (await handle(new Request(origin + '/api/auth/sign-out'))).status,
  ).toBe(405)
  expect(mockAuth.handler).not.toHaveBeenCalled()
})

test('forwards cookies without exposing the token and preserves rate-limit retries', async () => {
  mockAuth.handler.mockResolvedValueOnce(
    Response.json(
      { token: 'test-session-token' },
      {
        headers: [
          ['Set-Cookie', 'session=fixture; HttpOnly; SameSite=Lax'],
          ['Set-Cookie', 'old=; Max-Age=0'],
        ],
      },
    ),
  )
  const signedIn = await handle(post('sign-in/email'))
  expect(signedIn.status).toBe(204)
  expect(signedIn.headers.getSetCookie()).toHaveLength(2)
  expect(await signedIn.text()).toBe('')

  mockAuth.handler.mockResolvedValueOnce(
    new Response(null, {
      status: 429,
      headers: { 'X-Retry-After': '42' },
    }),
  )
  const limited = await handle(post('sign-in/email'))
  expect(limited.status).toBe(429)
  expect(limited.headers.get('retry-after')).toBe('42')
})

test('keeps login return URLs inside the learning workspace', () => {
  expect(workspaceReturnTo('/workspace/classroom?lesson=copy#check')).toBe(
    '/workspace/classroom?lesson=copy#check',
  )
  for (const url of [
    '//other.example',
    '/workspace/../login',
    '/workspace\\other.example',
    '/preview/overview',
  ]) {
    expect(workspaceReturnTo(url)).toBe('/workspace/overview')
  }
})
