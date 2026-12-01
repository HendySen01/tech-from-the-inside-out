<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { WorkspaceUser } from '../shared/auth'
import AuthForm from './auth/AuthForm.vue'
import AuthLayout from './auth/AuthLayout.vue'
import {
  authPage,
  isWorkspacePath,
  readWorkspaceUser,
  submitAuth,
  workspaceReturnTo,
} from './auth/session'
import LearningWorkspace from './preview/LearningWorkspace.vue'

const path = location.pathname.replace(/\/$/, '')
const isPrivate = isWorkspacePath(path)
const register = path === '/register'
const isAuthPage = register || path === '/login'
const returnTo = workspaceReturnTo(
  new URLSearchParams(location.search).get('next'),
)
const login = authPage(
  'login',
  workspaceReturnTo(location.pathname + location.search + location.hash),
)

const user = ref<WorkspaceUser | null>(null)
const sessionError = ref(false)
const signingOut = ref(false)
const signOutError = ref('')
let check: AbortController | undefined
let channel: BroadcastChannel | undefined

async function restoreSession(reset = false) {
  if (reset) user.value = null
  sessionError.value = false
  check?.abort()
  const pending = new AbortController()
  check = pending
  try {
    const current = await readWorkspaceUser(pending.signal)
    if (pending.signal.aborted) return
    user.value = current
    if (!current) location.replace(login)
  } catch {
    if (pending.signal.aborted) return
    if (!user.value) sessionError.value = true
  }
}

function recheckVisible() {
  if (document.visibilityState === 'visible' && !signingOut.value) {
    void restoreSession()
  }
}

function recheckRestored(event: PageTransitionEvent) {
  if (event.persisted) void restoreSession(true)
}

function authenticated() {
  channel?.postMessage('session-changed')
  location.replace(returnTo)
}

async function signOut() {
  if (signingOut.value) return
  signingOut.value = true
  signOutError.value = ''
  const error = await submitAuth('sign-out')
  if (error) {
    signOutError.value = error
    signingOut.value = false
    return
  }
  check?.abort()
  user.value = null
  channel?.postMessage('session-changed')
  location.replace('/login')
}

onMounted(() => {
  if ((isAuthPage || isPrivate) && typeof BroadcastChannel === 'function') {
    channel = new BroadcastChannel('inside-out-auth')
  }
  if (isAuthPage) {
    document.title = `${register ? '创建账户' : '登录'} · Tech from the Inside Out`
  }
  if (!isPrivate) return
  document.title = '个人工作区 · Tech from the Inside Out'
  if (channel)
    channel.onmessage = () => {
      void restoreSession(true)
    }
  document.addEventListener('visibilitychange', recheckVisible)
  window.addEventListener('pageshow', recheckRestored)
  void restoreSession()
})

onUnmounted(() => {
  check?.abort()
  channel?.close()
  document.removeEventListener('visibilitychange', recheckVisible)
  window.removeEventListener('pageshow', recheckRestored)
})
</script>

<template>
  <AuthForm
    v-if="isAuthPage"
    :register="register"
    :return-to="returnTo"
    @authenticated="authenticated"
  />
  <LearningWorkspace
    v-else-if="!isPrivate || user"
    :key="user?.id ?? 'guest'"
    :user="user ?? undefined"
    :signing-out="signingOut"
    :sign-out-error="signOutError"
    @sign-out="signOut"
    @session-changed="restoreSession(true)"
  />
  <AuthLayout v-else>
    <h1 id="auth-title">个人工作区</h1>
    <template v-if="sessionError">
      <p class="auth-error" role="alert">暂时无法确认登录状态，请重试。</p>
      <div class="actions">
        <button class="button primary" type="button" @click="restoreSession()">
          重试
        </button>
        <a class="button" :href="login">前往登录</a>
      </div>
    </template>
    <p v-else class="auth-session-status" role="status">
      <span class="auth-spinner" aria-hidden="true" /> 正在确认登录状态…
    </p>
  </AuthLayout>
</template>
