<script setup lang="ts">
import { computed } from 'vue'
import {
  validateCourse,
  type TeachingCourse,
} from '../../shared/teaching/schema'
import UiIcon from '../components/UiIcon.vue'
import LessonRenderer from './LessonRenderer.vue'

const props = withDefaults(
  defineProps<{
    content: unknown
    expected?: Pick<TeachingCourse['course'], 'id' | 'version'>
    completed?: string[]
    storageWarning?: boolean
    trackCompletion?: boolean
    previewLessonIds?: string[]
    outlineUrl?: string
  }>(),
  { completed: () => [], previewLessonIds: () => [] },
)
const emit = defineEmits<{ toggleComplete: [id: string] }>()

const parsed = computed(() => validateCourse(props.content, props.expected))
const lessons = computed(() =>
  parsed.value.ok
    ? parsed.value.data.modules.flatMap(({ lessons }) => lessons)
    : [],
)
const formal = computed(() =>
  lessons.value.filter(({ id }) => !props.previewLessonIds.includes(id)),
)
const count = computed(
  () => formal.value.filter(({ id }) => props.completed.includes(id)).length,
)
</script>

<template>
  <header v-if="!parsed.ok" class="page-intro classroom-intro">
    <h1 id="project-title">课程暂时无法显示</h1>
    <p role="alert">{{ parsed.message }}</p>
  </header>
  <template v-else>
    <header class="page-intro classroom-intro">
      <p class="eyebrow">
        <span
          v-if="parsed.data.modules[0].introduction.mark"
          class="js-mark compact"
          >{{ parsed.data.modules[0].introduction.mark }}</span
        >
        {{ parsed.data.modules[0].introduction.label }}
      </p>
      <h1 id="project-title">
        {{ parsed.data.modules[0].introduction.heading }}
      </h1>
      <p>{{ parsed.data.modules[0].introduction.description }}</p>
    </header>
    <div class="classroom-grid">
      <aside class="classroom-toc panel" aria-labelledby="toc-title">
        <h2 id="toc-title">本课目录</h2>
        <nav aria-labelledby="toc-title">
          <ol>
            <li v-for="(lesson, index) in lessons" :key="lesson.id">
              <a :href="'#' + lesson.id">
                <span
                  class="mono"
                  :class="{ complete: completed.includes(lesson.id) }"
                >
                  <UiIcon v-if="completed.includes(lesson.id)" name="check" />
                  <template v-else-if="previewLessonIds.includes(lesson.id)"
                    >–</template
                  >
                  <template v-else>{{
                    String(index + 1).padStart(2, '0')
                  }}</template>
                </span>
                {{ lesson.title }}
                <small v-if="previewLessonIds.includes(lesson.id)">预习</small>
                <span v-if="completed.includes(lesson.id)" class="sr-only"
                  >，已完成</span
                >
              </a>
            </li>
          </ol>
        </nav>
        <template v-if="trackCompletion">
          <div class="toc-progress" role="status">
            <span>课程进度</span
            ><strong>{{ count }} / {{ formal.length }}</strong>
          </div>
          <progress :value="count" :max="formal.length" aria-label="本课进度" />
        </template>
        <a v-if="outlineUrl" :href="outlineUrl" class="text-link"
          >查看待开放课节</a
        >
        <p v-if="storageWarning" role="status" class="muted">
          浏览器无法保存进度。当前页面仍可记录完成状态。
        </p>
      </aside>
      <article
        class="classroom-content"
        :aria-label="parsed.data.modules[0].title + '课堂正文'"
      >
        <LessonRenderer
          v-for="lesson in lessons"
          :key="lesson.id"
          :course="parsed.data.course"
          :lesson="lesson"
          :completed="completed.includes(lesson.id)"
          :track-completion="trackCompletion"
          @toggle-complete="emit('toggleComplete', $event)"
        />
      </article>
    </div>
  </template>
</template>
