<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import {
  teachingLessonSchema,
  type TeachingLesson,
} from '../../shared/teaching/schema'
import LessonRenderer from '../teaching/LessonRenderer.vue'
import { providePublishedLessonLinks } from './learning-scope'

const pending = new AbortController()
const released = ref<{ version: number; lesson: TeachingLesson }>()
const message = ref('正在读取课件…')
const { pageUrl } = providePublishedLessonLinks('studio-test-lesson')
onMounted(async () => {
  try {
    const response = await fetch('/api/published-lesson?course=studio-test', {
      signal: pending.signal,
    })
    if (response.status === 404) {
      message.value = '当前没有已发布的版本。'
      return
    }
    if (!response.ok) throw new Error('课件服务暂时不可用。')
    const { version, lesson } = await response.json()
    if (!Number.isSafeInteger(version) || version < 1)
      throw new Error('课件版本无效。')
    released.value = { version, lesson: teachingLessonSchema.parse(lesson) }
  } catch {
    if (!pending.signal.aborted)
      message.value = '暂时无法读取课件，请稍后再试。'
  }
})
onUnmounted(() => pending.abort())
</script>

<template>
  <LessonRenderer
    v-if="released"
    :lesson="released.lesson"
    :course="{
      id: 'studio-test',
      title: 'Studio 测试课程',
      version: released.version,
    }"
    module-title="Studio 测试课程"
    :lesson-number="1"
    :preview="false"
    :completed="false"
    :track-completion="false"
  >
    <template #navigation
      ><a class="button" :href="pageUrl('classroom')"
        >返回 JavaScript 课堂</a
      ></template
    >
  </LessonRenderer>
  <template v-else>
    <h1 id="project-title">Studio 测试课程</h1>
    <p role="status">{{ message }}</p>
    <a class="button" :href="pageUrl('classroom')">返回 JavaScript 课堂</a>
  </template>
</template>
