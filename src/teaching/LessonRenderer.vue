<script setup lang="ts">
import { computed } from 'vue'
import type {
  LessonAddress,
  TeachingLesson,
} from '../../shared/teaching/schema'
import LessonComplete from '../components/LessonComplete.vue'
import UiIcon from '../components/UiIcon.vue'
import { useLearningScope } from '../preview/learning-scope'
import { resolveBlock } from './registry'

const props = defineProps<{
  lesson: TeachingLesson
  course: LessonAddress['course']
  moduleTitle: string
  mark?: string
  lessonNumber: number
  preview: boolean
  completed: boolean
  trackCompletion: boolean
  labelledBy?: string
  releasedVersion?: number
  draftRevision?: number
}>()
const emit = defineEmits<{ toggleComplete: [id: string] }>()
const { pageUrl } = useLearningScope()
const address = computed(() => ({
  course: props.releasedVersion
    ? { ...props.course, version: props.releasedVersion }
    : props.course,
  lessonId: props.lesson.id,
  released: props.releasedVersion !== undefined,
  draftRevision: props.draftRevision,
}))
const blocks = computed(() =>
  props.lesson.blocks.map((block) => ({
    block,
    component: resolveBlock(block.type),
    context:
      block.type === 'value-classifier' || block.type === 'configured-diagram'
        ? {}
        : { address: address.value },
  })),
)
</script>

<template>
  <section
    :id="lesson.id"
    class="lesson-section"
    :aria-labelledby="labelledBy ?? 'project-title'"
  >
    <header class="page-intro lesson-intro">
      <p v-if="!labelledBy" class="eyebrow">
        <span v-if="mark" class="js-mark compact">{{ mark }}</span>
        {{ moduleTitle }}
      </p>
      <div class="lesson-meta">
        <span v-if="!labelledBy">{{
          preview ? '预习课' : `第 ${String(lessonNumber).padStart(2, '0')} 课`
        }}</span>
        <span v-if="lesson.durationMinutes"
          >约 {{ lesson.durationMinutes }} 分钟</span
        >
      </div>
      <h1 v-if="!labelledBy" id="project-title" tabindex="-1">
        {{ lesson.title }}
      </h1>
      <div class="lesson-objectives">
        <h2>学习目标</h2>
        <ul>
          <li v-for="objective in lesson.objectives" :key="objective">
            {{ objective }}
          </li>
        </ul>
      </div>
    </header>
    <div class="classroom-grid">
      <slot name="directory" />
      <article
        class="classroom-content"
        :aria-labelledby="labelledBy ?? 'project-title'"
      >
        <div
          v-for="{ block, component, context } in blocks"
          :id="lesson.id + '--' + block.id"
          :key="
            block.type === 'coding-challenge'
              ? block.id + ':' + block.version
              : block.id
          "
          class="lesson-block"
        >
          <component
            v-if="component"
            :is="component"
            :block="block"
            v-bind="context"
          />
          <p v-else role="alert">此内容块当前无法显示。</p>
        </div>
        <div
          v-if="trackCompletion || lesson.actions?.length"
          class="actions lesson-actions"
        >
          <LessonComplete
            v-if="trackCompletion"
            :done="completed"
            @toggle="emit('toggleComplete', lesson.id)"
          />
          <template v-for="action in lesson.actions" :key="action.target">
            <a
              v-if="action.target === 'playground'"
              class="button"
              :href="pageUrl('playground?preset=' + action.preset)"
            >
              {{ action.label }}<UiIcon name="arrow" />
            </a>
            <a v-else class="text-link" :href="pageUrl('paths')">{{
              action.label
            }}</a>
          </template>
        </div>
        <slot name="navigation" />
      </article>
    </div>
  </section>
</template>
