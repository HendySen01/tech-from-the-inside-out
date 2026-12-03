<script setup lang="ts">
import { computed, onMounted, shallowRef, ref, watch, nextTick } from 'vue'
import type { TeachingLesson } from '../../shared/teaching/schema'
import { provideDraftLearningScope } from '../preview/learning-scope'
import { javascriptContent } from '../teaching/content/javascript'
import LessonRenderer from '../teaching/LessonRenderer.vue'

const draft = shallowRef<{
  lesson: TeachingLesson
  revision: number
  origin?: 'edited' | 'author-edit'
  authoredBy?: string
  review: 'pending' | 'approved'
  exampleLabel?: string
  capabilityGaps: string[]
  moduleTitle: string
  lessonNumber: number
}>()
const failed = ref(false)
const hash = ref(location.hash.slice(1))
window.addEventListener('hashchange', () => {
  hash.value = location.hash.slice(1)
})
provideDraftLearningScope()
const course = { id: 'javascript-draft', title: 'JavaScript', version: 1 }
const reference = computed(() => {
  if (!draft.value || !hash.value) return
  const id = hash.value.split('--')[0]
  if (id === draft.value.lesson.id) return
  return javascriptContent.modules
    .flatMap(({ lessons }) => lessons)
    .find(({ id: lessonId }) => lessonId === id)
})
const lesson = computed(() =>
  reference.value
    ? { ...reference.value, actions: undefined }
    : draft.value?.lesson,
)
watch(hash, async () => {
  await nextTick()
  document.getElementById(hash.value)?.scrollIntoView()
})

onMounted(async () => {
  try {
    const response = await fetch('/draft')
    if (!response.ok) throw new Error()
    draft.value = await response.json()
  } catch {
    failed.value = true
  }
})
</script>

<template>
  <main class="draft-preview" aria-label="课程草稿预览">
    <p v-if="failed" role="alert">无法读取课程草稿。</p>
    <template v-else-if="draft && lesson">
      <header class="draft-banner">
        <h2>
          本地草稿 · 版本 {{ draft.revision }} ·
          <template v-if="draft.origin === 'edited'">离线校订 · </template>
          <template v-if="draft.origin === 'author-edit'">作者修订 · </template>
          <template v-if="draft.authoredBy"
            >作者制作（{{ draft.authoredBy }}） ·
          </template>
          {{
            draft.review === 'approved' ? '已通过本地教学审核' : '待教学审核'
          }}
        </h2>
        <p v-if="draft.exampleLabel && !reference">{{ draft.exampleLabel }}</p>
        <a v-if="reference" class="text-link" :href="'#' + draft.lesson.id"
          >返回草稿</a
        >
        <template v-else-if="draft.capabilityGaps.length">
          <h3>所需组件能力</h3>
          <ul>
            <li v-for="gap in draft.capabilityGaps" :key="gap">{{ gap }}</li>
          </ul>
        </template>
      </header>
      <LessonRenderer
        :key="lesson.id"
        :lesson="lesson"
        :course="course"
        :module-title="reference ? '参考课节' : draft.moduleTitle"
        :lesson-number="draft.lessonNumber"
        :preview="Boolean(reference)"
        :completed="false"
        :track-completion="false"
      />
    </template>
    <p v-else role="status">正在读取草稿…</p>
  </main>
</template>

<style scoped>
.draft-preview {
  width: min(1080px, calc(100% - 2rem));
  margin: 1.5rem auto;
}
.draft-banner {
  padding: 1rem 0;
  border-bottom: 1px solid currentColor;
  margin-bottom: 1.5rem;
}
.draft-banner h2 {
  font-size: 1rem;
  margin: 0;
}
.draft-preview :deep(.classroom-grid) {
  grid-template-columns: minmax(0, 1fr);
}
</style>
