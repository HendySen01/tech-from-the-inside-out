<script setup lang="ts">
import { javascript } from '../../shared/javascript'
import { lessonIds, type LessonId } from '../../shared/learning'
import CourseClassroom from '../teaching/CourseClassroom.vue'
import { javascriptContent } from '../teaching/content/javascript'
import { previewLessonIds } from './lessons'
import { useLearningScope } from './learning-scope'

defineProps<{ completed: LessonId[]; storageWarning: boolean }>()
const emit = defineEmits<{
  toggleComplete: [id: LessonId]
  lessonChange: [id: LessonId]
}>()
const expected = { id: javascript.slug, version: javascript.version }
const { pageUrl } = useLearningScope()

function toggleComplete(id: string) {
  const lesson = lessonIds.find((lesson) => lesson === id)
  if (lesson) emit('toggleComplete', lesson)
}

function lessonChange(id: string) {
  const lesson = lessonIds.find((lesson) => lesson === id)
  if (lesson) emit('lessonChange', lesson)
}
</script>

<template>
  <CourseClassroom
    :content="javascriptContent"
    :expected="expected"
    :completed="completed"
    :storage-warning="storageWarning"
    :preview-lesson-ids="previewLessonIds"
    :outline-url="pageUrl('paths#javascript-outline')"
    track-completion
    @toggle-complete="toggleComplete"
    @lesson-change="lessonChange"
  />
</template>
