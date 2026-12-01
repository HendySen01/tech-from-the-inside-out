<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import UiIcon from '../components/UiIcon.vue'
import type { WorkspaceUser } from '../../shared/auth'
import { provideLearningScope } from './learning-scope'
import ClassroomPage from './ClassroomPage.vue'
import OverviewPage from './OverviewPage.vue'
import PathsPage from './PathsPage.vue'
import PlaygroundPage from './PlaygroundPage.vue'
import { lessons, readProgress, saveProgress, type LessonId } from './lessons'

const props = defineProps<{
  user?: WorkspaceUser
  signingOut?: boolean
  signOutError?: string
}>()
defineEmits<{ signOut: [] }>()
const { pageUrl, storageKey } = provideLearningScope(props.user?.id)

const pages = [
  { id: 'overview', title: '学习首页', component: OverviewPage },
  { id: 'paths', title: '学习路线', component: PathsPage },
  { id: 'classroom', title: '交互课堂', component: ClassroomPage },
  { id: 'playground', title: '代码实验室', component: PlaygroundPage },
] as const

const page =
  pages.find(
    ({ id }) => location.pathname.replace(/\/$/, '') === pageUrl(id),
  ) ?? pages[0]
const progressKey = storageKey('lessons.v1')
const completed = ref(readProgress(progressKey))
const storageWarning = ref(false)
const nextLesson = computed(
  () => lessons.find(({ id }) => !completed.value.includes(id)) ?? lessons[0],
)
const courseLink = computed(() => pageUrl(`classroom#${nextLesson.value.id}`))

function toggleComplete(id: LessonId) {
  completed.value = completed.value.includes(id)
    ? completed.value.filter((lesson) => lesson !== id)
    : [...completed.value, id]
  storageWarning.value = !saveProgress(progressKey, completed.value)
}

onMounted(async () => {
  document.title = `${page.title} · Tech from the Inside Out`
  await nextTick()
  const anchor = location.hash.slice(1)
  if (!anchor) return
  const target = document.getElementById(anchor)
  target?.scrollIntoView?.()
  target?.focus({ preventScroll: true })
})
</script>

<template>
  <a class="skip-link" href="#main-content">跳到主要内容</a>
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
          :value="completed.length"
          :max="lessons.length"
          aria-label="当前课程进度"
        />
        <small
          >{{ completed.length }} / {{ lessons.length }} 个节点已完成</small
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
        />
        <PathsPage v-else-if="page.id === 'paths'" :completed="completed" />
        <ClassroomPage
          v-else-if="page.id === 'classroom'"
          :completed="completed"
          :storage-warning="storageWarning"
          @toggle-complete="toggleComplete"
        />
        <PlaygroundPage v-else />
      </main>
    </div>
  </div>
</template>
