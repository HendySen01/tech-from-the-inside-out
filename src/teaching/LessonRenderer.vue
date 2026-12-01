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
  completed: boolean
  trackCompletion: boolean
}>()
const emit = defineEmits<{ toggleComplete: [id: string] }>()
const { pageUrl } = useLearningScope()
const address = computed(() => ({
  course: props.course,
  lessonId: props.lesson.id,
}))
const blocks = computed(() =>
  props.lesson.blocks.map((block) => ({
    block,
    component: resolveBlock(block.type),
  })),
)
</script>

<template>
  <section
    :id="lesson.id"
    class="lesson-section"
    :aria-labelledby="lesson.id + '-heading'"
    tabindex="-1"
  >
    <h2 :id="lesson.id + '-heading'">{{ lesson.title }}</h2>
    <template v-for="{ block, component } in blocks" :key="block.id">
      <component
        :is="component"
        v-if="component"
        :block="block"
        :address="address"
      />
      <p v-else role="alert">此内容块当前无法显示。</p>
    </template>
    <div v-if="lesson.actions?.length" class="actions">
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
    <LessonComplete
      v-else-if="trackCompletion"
      :done="completed"
      @toggle="emit('toggleComplete', lesson.id)"
    />
  </section>
</template>
