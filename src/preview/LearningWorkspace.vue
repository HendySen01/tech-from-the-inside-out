<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  shallowRef,
  watch,
} from 'vue'
import UiIcon from '../components/UiIcon.vue'
import type { WorkspaceUser } from '../../shared/auth'
import { lessonIds } from '../../shared/learning'
import { readLegacyLearning } from '../learning/legacy'
import SyncStatus from '../learning/SyncStatus.vue'
import { provideLearningScope } from './learning-scope'
import { focusLocation } from './location-focus'
import ClassroomPage from './ClassroomPage.vue'
import OverviewPage from './OverviewPage.vue'
import PathsPage from './PathsPage.vue'
import PlaygroundPage from './PlaygroundPage.vue'
import PublishedClassroom from './PublishedClassroom.vue'
import AuthorClassroom from './AuthorClassroom.vue'
import {
  availableLessons,
  readProgress,
  saveProgress,
  type LessonId,
} from './lessons'
import {
  officialReleases,
  type OfficialRelease,
} from '../../shared/teaching/releases'

const CodingChallengePreview = import.meta.env.DEV
  ? defineAsyncComponent(() => import('./CodingChallengePreview.vue'))
  : undefined

const props = defineProps<{
  path: string
  search: string
  user?: WorkspaceUser
  signingOut?: boolean
  signOutError?: string
}>()
const emit = defineEmits<{ signOut: []; sessionChanged: [] }>()
const { pageUrl, storageKey, sync } = provideLearningScope(props.user?.id, () =>
  emit('sessionChanged'),
)

const challengeId = computed(() =>
  new URLSearchParams(props.search).get('challenge'),
)

const pages = [
  { id: 'overview', title: '学习首页', component: OverviewPage },
  { id: 'paths', title: '学习路线', component: PathsPage },
  { id: 'classroom', title: '交互课堂', component: ClassroomPage },
  { id: 'playground', title: '代码实验室', component: PlaygroundPage },
] as const

const page = computed(
  () => pages.find(({ id }) => props.path === pageUrl(id)) ?? pages[0],
)
const publishedClassroom = computed(
  () => new URLSearchParams(props.search).get('course') === 'studio-test',
)
const authorDraft = computed(() => {
  const query = new URLSearchParams(props.search)
  const lesson = query.get('draft')
  const revision = query.get('revision')
  return lesson &&
    /^[a-z0-9-]+$/.test(lesson) &&
    revision &&
    /^[1-9]\d{0,4}$/.test(revision)
    ? { lesson, revision }
    : undefined
})
const progressKey = storageKey('lessons.v1')
const guestCompleted = ref(sync ? [] : readProgress(progressKey))
const completed = computed(() =>
  sync
    ? lessonIds.filter((lesson) => {
        const change = sync.current(`completion:${lesson}`)
        return change?.kind === 'completion' && change.done
      })
    : guestCompleted.value,
)
const legacy = sync ? readLegacyLearning(storageKey) : []
const storageWarning = ref(false)
const releases = shallowRef<OfficialRelease[]>([])
const lessons = computed(() => availableLessons(releases.value))
const formalLessons = computed(() =>
  lessons.value.filter(({ stage }) => stage === 'formal'),
)
const releaseRequest = new AbortController()
onMounted(async () => {
  try {
    const response = await fetch('/api/published-lesson?course=javascript', {
      signal: releaseRequest.signal,
    })
    if (!response.ok) return
    const result = officialReleases.safeParse(await response.json())
    if (result.success && !releaseRequest.signal.aborted)
      releases.value = result.data
  } catch {
    // Bundled lessons stay available while the publication service is unreachable.
  }
})
onUnmounted(() => releaseRequest.abort())
const formalCompleted = computed(
  () =>
    formalLessons.value.filter(({ id }) => completed.value.includes(id)).length,
)
const nextLesson = computed(
  () =>
    formalLessons.value.find(({ id }) => !completed.value.includes(id)) ??
    formalLessons.value[0],
)
const lastPosition = computed(() => {
  const change = sync?.current('position')
  return change?.kind === 'position' ? change.target : undefined
})
const courseLink = computed(() => {
  const target = lastPosition.value
  if (target?.page === 'playground')
    return pageUrl(`playground?preset=${target.preset}`)
  const available = lessons.value.find(({ id }) => id === target?.lesson)
  return pageUrl(`classroom#${available?.id ?? nextLesson.value.id}`)
})

function recordClassroomPosition(lesson: LessonId) {
  if (sync?.ready.value)
    sync.set({ kind: 'position', target: { page: 'classroom', lesson } })
}

const classroomLesson = ref<LessonId>()

function toggleComplete(id: LessonId) {
  if (sync) {
    sync.set({
      kind: 'completion',
      lesson: id,
      done: !completed.value.includes(id),
    })
    recordClassroomPosition(id)
    return
  }
  guestCompleted.value = completed.value.includes(id)
    ? completed.value.filter((lesson) => lesson !== id)
    : [...completed.value, id]
  storageWarning.value = !saveProgress(progressKey, guestCompleted.value)
}

if (sync) {
  watch([sync.ready, classroomLesson], ([ready, lesson]) => {
    const requested = location.hash.slice(1).split('--')[0]
    if (
      ready &&
      lesson &&
      page.value.id === 'classroom' &&
      (!requested || requested === lesson)
    )
      recordClassroomPosition(lesson)
  })
}

function skipToClassroom(event: MouseEvent) {
  if (page.value.id !== 'classroom') return
  event.preventDefault()
  const main = document.getElementById('main-content')
  main?.scrollIntoView?.()
  main?.focus({ preventScroll: true })
}

watch(
  page,
  (current) => {
    document.title = `${current.title} · Tech from the Inside Out`
    if (current.id !== 'classroom') classroomLesson.value = undefined
  },
  { immediate: true },
)

onMounted(async () => {
  if (page.value.id === 'classroom') return
  await nextTick()
  const anchor = location.hash.slice(1)
  if (!anchor) return
  const target = document.getElementById(anchor)
  target?.scrollIntoView?.()
  if (target?.tabIndex === -1) focusLocation(target, true)
})
</script>

<template>
  <a class="skip-link" href="#main-content" @click="skipToClassroom"
    >跳到主要内容</a
  >
  <div class="workspace">
    <aside class="sidebar">
      <a
        class="brand"
        :href="pageUrl('overview')"
        aria-label="Tech from the Inside Out 学习首页"
      >
        <span class="brand-mark"><UiIcon name="logo" /></span>
        <span>Inside Out<span class="brand-subtitle">DEVELOPER LAB</span></span>
      </a>
      <a v-if="user?.canAuthor" class="button" href="/studio">Course Studio</a>
      <nav class="main-nav" aria-label="工作区导航">
        <span class="nav-label">工作区</span>
        <a
          v-for="item in pages"
          :key="item.id"
          :href="pageUrl(item.id)"
          :aria-current="page.id === item.id ? 'page' : undefined"
          class="nav-link"
        >
          <UiIcon :name="item.id" /><span>{{ item.title }}</span>
        </a>
      </nav>
      <section class="sidebar-course" aria-label="当前课程">
        <p class="nav-label">当前课程</p>
        <a class="sidebar-course-link" :href="courseLink">
          <span class="js-mark">JS</span>
          <span><strong>JavaScript</strong><small>值与对象</small></span>
          <UiIcon name="chevron" />
        </a>
        <progress
          :value="formalCompleted"
          :max="formalLessons.length"
          aria-label="当前课程进度"
        />
        <small
          >{{ formalCompleted }} /
          {{ formalLessons.length }} 节正式课已完成</small
        >
      </section>
      <div class="sidebar-footer">
        <span class="status-dot" /> {{ user ? '个人工作区' : '本机访客预览' }}
      </div>
    </aside>

    <div class="workspace-body">
      <header class="topbar">
        <div class="breadcrumbs">
          <span>Developer Lab</span><UiIcon name="chevron" /><strong>{{
            page.title
          }}</strong>
        </div>
        <div v-if="user" class="account-controls">
          <span class="account-name" :title="user.name">{{ user.name }}</span>
          <a class="button" href="/preview/overview">访客预览</a>
          <button
            class="button"
            type="button"
            :disabled="signingOut"
            @click="$emit('signOut')"
          >
            {{ signingOut ? '正在退出…' : '退出登录' }}
          </button>
        </div>
        <a v-else class="button" href="/workspace/overview">个人工作区</a>
      </header>
      <p v-if="signOutError" class="auth-error account-error" role="alert">
        {{ signOutError }}
      </p>
      <SyncStatus v-if="sync" :sync="sync" :legacy="legacy" />
      <main
        id="main-content"
        class="main-content"
        :class="{ 'main-workbench': page.id === 'playground' }"
        tabindex="-1"
        aria-labelledby="project-title"
      >
        <OverviewPage
          v-if="page.id === 'overview'"
          :completed="completed"
          :course-link="courseLink"
          :resuming="!!lastPosition"
          :lessons="lessons"
        />
        <PathsPage
          v-else-if="page.id === 'paths'"
          :completed="completed"
          :lessons="lessons"
        />
        <AuthorClassroom
          v-else-if="page.id === 'classroom' && authorDraft && user?.canAuthor"
          :key="authorDraft.lesson + ':' + authorDraft.revision"
          :lesson-id="authorDraft.lesson"
          :revision="authorDraft.revision"
          :author-id="user.id"
        />
        <template v-else-if="page.id === 'classroom' && authorDraft">
          <h1 id="project-title">作者课堂预览</h1>
          <p role="status">此课件预览需要作者权限。</p>
        </template>
        <ClassroomPage
          v-else-if="page.id === 'classroom' && !publishedClassroom"
          :completed="completed"
          :storage-warning="storageWarning"
          :releases="releases"
          :preview-lesson-ids="
            lessons
              .filter(({ stage }) => stage === 'preview')
              .map(({ id }) => id)
          "
          @toggle-complete="toggleComplete"
          @lesson-change="classroomLesson = $event"
        />
        <PublishedClassroom v-else-if="page.id === 'classroom'" />
        <component
          v-else-if="CodingChallengePreview && challengeId !== null"
          :is="CodingChallengePreview"
          :key="search"
          :challenge-id="challengeId"
        />
        <PlaygroundPage v-else :key="search" />
      </main>
    </div>
  </div>
</template>
