<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onMounted,
  onUnmounted,
  ref,
  watch,
} from 'vue'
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
import { useNavigation } from './navigation'
import LearningWorkspace from './preview/LearningWorkspace.vue'

const { route, go } = useNavigation()
const path = computed(() => route.value.pathname.replace(/\/$/, ''))
const isStudio = computed(() => path.value === '/studio')
const isPrivate = computed(() => isStudio.value || isWorkspacePath(path.value))
const CourseStudio = defineAsyncComponent(
  () => import('./course-studio/CourseStudio.vue'),
)
const learningReturn = ref('/workspace/overview')
watch(
  route,
  (current) => {
    if (isWorkspacePath(current.pathname))
      learningReturn.value = current.pathname + current.search + current.hash
  },
  { immediate: true },
)
const register = computed(() => path.value === '/register')
const isAuthPage = computed(() => register.value || path.value === '/login')
const returnTo = computed(() =>
  workspaceReturnTo(route.value.searchParams.get('next')),
)
const login = computed(() => {
  const { pathname, search, hash } = location
  return authPage('login', workspaceReturnTo(pathname + search + hash))
})

// Only a server response can establish an account. Retain that result in this
// document while preview and workspace routes switch between learning scopes.
const user = ref<WorkspaceUser | null>()
const workspaceUser = computed(() =>
  isPrivate.value ? (user.value ?? undefined) : undefined,
)
const sessionError = ref(false)
const signingOut = ref(false)
const signOutError = ref('')
let check: AbortController | undefined
let channel: BroadcastChannel | undefined

function restoreSession(invalidate = false) {
  if (signingOut.value) return
  if (invalidate) {
    check?.abort()
    check = undefined
    user.value = undefined
  }
  if (check) return
  sessionError.value = false
  const pending = new AbortController()
  check = pending
  void readWorkspaceUser(pending.signal)
    .then((current) => {
      if (pending.signal.aborted) return
      user.value = current
      if (!current && isPrivate.value) go(login.value, true)
    })
    .catch(() => {
      if (!pending.signal.aborted && !user.value && isPrivate.value)
        sessionError.value = true
    })
    .finally(() => {
      if (check === pending) check = undefined
    })
}

function recheckVisible() {
  if (document.visibilityState === 'visible' && !isAuthPage.value)
    restoreSession()
}

function recheckRestored(event: PageTransitionEvent) {
  if (event.persisted && !isAuthPage.value) restoreSession()
}

function sessionChanged() {
  restoreSession(true)
}

function authenticated() {
  channel?.postMessage('session-changed')
  go(returnTo.value, true)
  sessionChanged()
}

async function signOut() {
  if (signingOut.value) return
  signingOut.value = true
  signOutError.value = ''
  const error = await submitAuth('sign-out')
  signingOut.value = false
  if (error) {
    signOutError.value = error
    restoreSession()
    return
  }
  check?.abort()
  check = undefined
  user.value = null
  channel?.postMessage('session-changed')
  go('/login', true)
}

watch(
  [isAuthPage, register],
  ([auth, creating]) => {
    if (auth)
      document.title = `${creating ? '创建账户' : '登录'} · Tech from the Inside Out`
  },
  { immediate: true },
)

watch(isPrivate, (privatePage) => {
  if (!privatePage) return
  if (user.value === null) go(login.value, true)
  else if (!user.value) restoreSession()
})

onMounted(() => {
  if (typeof BroadcastChannel === 'function') {
    channel = new BroadcastChannel('inside-out-auth')
    channel.onmessage = ({ data }) => {
      if (data === 'session-changed') sessionChanged()
    }
  }
  document.addEventListener('visibilitychange', recheckVisible)
  window.addEventListener('pageshow', recheckRestored)
  if (!isAuthPage.value) restoreSession()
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
    :key="path"
    :register="register"
    :return-to="returnTo"
    @authenticated="authenticated"
  />
  <CourseStudio
    v-else-if="isStudio && user?.canAuthor"
    :key="user.id"
    :learning-url="learningReturn"
    :author-id="user.id"
    @session-changed="restoreSession()"
  />
  <AuthLayout v-else-if="isStudio && user">
    <h1 id="auth-title">需要课程作者权限</h1>
    <a class="button" href="/workspace/overview">返回学习工作区</a>
  </AuthLayout>
  <LearningWorkspace
    v-else-if="!isPrivate || user"
    :key="isPrivate ? 'account:' + workspaceUser?.id : 'guest'"
    :user="workspaceUser"
    :path="path"
    :search="route.search"
    :signing-out="signingOut"
    :sign-out-error="signOutError"
    @sign-out="signOut"
    @session-changed="sessionChanged"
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
