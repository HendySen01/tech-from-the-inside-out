import type { WorkspaceUser } from '../../shared/auth'

const defaultWorkspace = '/workspace/overview'
const workspacePath =
  /^\/(?:studio|workspace(?:\/(?:overview|paths|classroom|playground))?)\/?$/

export function isWorkspacePath(path: string) {
  return path === '/workspace' || path.startsWith('/workspace/')
}

export function workspaceReturnTo(value: string | null) {
  if (!value || !workspacePath.test(value.split(/[?#]/, 1)[0])) {
    return defaultWorkspace
  }
  return value
}

export function authPage(page: 'login' | 'register', returnTo: string) {
  return `/${page}?${new URLSearchParams({ next: returnTo })}`
}

export async function readWorkspaceUser(signal: AbortSignal) {
  const response = await fetch('/api/auth/me', { signal, cache: 'no-store' })
  if (response.status === 401) return null
  if (!response.ok) throw new Error('Could not verify the session.')
  const user: Partial<WorkspaceUser> | null = await response.json()
  if (
    !user ||
    typeof user.id !== 'string' ||
    !user.id ||
    typeof user.name !== 'string'
  )
    throw new Error('Could not verify the session.')
  return { id: user.id, name: user.name, canAuthor: user.canAuthor === true }
}

const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: '邮箱或密码有误，请检查后重试。',
  USER_ALREADY_EXISTS: '这个邮箱已注册。你可以直接登录。',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: '这个邮箱已注册。你可以直接登录。',
  PASSWORD_TOO_SHORT: '密码长度不足。',
  PASSWORD_TOO_LONG: '密码超出长度上限。',
  rate_limited: '操作过于频繁，请稍后重试。',
  untrusted_origin: '请从当前站点的登录页面重试。',
  auth_unavailable: '认证服务暂时不可用，请稍后重试。',
}

export async function submitAuth(
  operation: 'sign-in/email' | 'sign-up/email' | 'sign-out',
  body: Record<string, string> = {},
): Promise<string | undefined> {
  try {
    const response = await fetch(`/api/auth/${operation}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (response.ok) return
    const payload = await response.json().catch(() => null)
    return messages[payload?.error] ?? '操作未完成，请检查输入或稍后重试。'
  } catch {
    return '网络连接失败，请重试。'
  }
}
