<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, shallowRef } from 'vue'
import { z } from 'zod/mini'
import { teachingLessonSchema } from '../../shared/teaching/schema'
import LessonRenderer from '../teaching/LessonRenderer.vue'
import { draftStorageKey, provideDraftLearningScope } from './learning-scope'

const props = defineProps<{
  lessonId: string
  revision: string
  authorId: string
}>()
const draftClassroom = z.strictObject({
  lesson: teachingLessonSchema,
  revision: z.int().check(z.positive()),
  lessonNumber: z.int().check(z.positive()),
  moduleTitle: z.string(),
})
const content = shallowRef<z.infer<typeof draftClassroom>>()
const message = shallowRef('正在读取作者课件…')
const pending = new AbortController()
const routing = new URLSearchParams({
  lesson: props.lessonId,
  revision: props.revision,
})
const route = (view: string) => '/api/studio?view=' + view + '&' + routing
const studioUrl =
  '/studio?' +
  new URLSearchParams({
    lesson: props.lessonId,
    revision: props.revision,
    tab: 'preview',
  })
provideDraftLearningScope(
  undefined,
  (query) => route('feedback') + '&' + query,
  (key) => draftStorageKey(props.authorId, props.lessonId, props.revision, key),
  (id) => (id === props.lessonId ? '#' + id : '/workspace/classroom#' + id),
)

onMounted(async () => {
  try {
    const response = await fetch(route('classroom'), { signal: pending.signal })
    if (!response.ok) {
      message.value =
        response.status === 404
          ? '找不到指定课件版本。'
          : '暂时无法读取作者课件。'
      return
    }
    const draft = draftClassroom.parse(await response.json())
    if (pending.signal.aborted) return
    if (
      draft.lesson.id !== props.lessonId ||
      String(draft.revision) !== props.revision
    )
      throw new Error('课件版本不一致。')
    content.value = draft
    await nextTick()
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  } catch {
    if (!pending.signal.aborted) message.value = '暂时无法读取作者课件。'
  }
})
onUnmounted(() => pending.abort())
</script>

<template>
  <template v-if="content">
    <p class="muted">
      作者课堂预览 · v{{ content.revision }} ·
      <a :href="studioUrl">返回 Course Studio</a>
    </p>
    <LessonRenderer
      class="author-classroom"
      :lesson="content.lesson"
      :draft-revision="content.revision"
      :course="{ id: 'javascript-draft', title: 'JavaScript', version: 1 }"
      :module-title="content.moduleTitle"
      :lesson-number="content.lessonNumber"
      :preview="false"
      :completed="false"
      :track-completion="false"
    >
      <template #directory>
        <aside class="classroom-toc panel">
          <h2>实验目录</h2>
          <nav aria-label="实验目录">
            <ul>
              <template v-for="block in content.lesson.blocks" :key="block.id">
                <li
                  v-if="
                    block.type === 'configured-lab' ||
                    block.type === 'experiment' ||
                    block.type === 'coding-challenge'
                  "
                >
                  <a :href="'#' + content.lesson.id + '--' + block.id">{{
                    block.type === 'coding-challenge'
                      ? block.challenge.title
                      : block.title
                  }}</a>
                </li>
              </template>
            </ul>
          </nav>
        </aside>
      </template>
    </LessonRenderer>
  </template>
  <template v-else>
    <h1 id="project-title">作者课堂预览</h1>
    <p role="status">{{ message }}</p>
  </template>
</template>
