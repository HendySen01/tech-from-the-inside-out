<script setup lang="ts">
import { javascript } from '../../shared/javascript'
import { lessonIds, type LessonId } from '../../shared/learning'
import CourseClassroom from '../teaching/CourseClassroom.vue'
import { javascriptContent } from '../teaching/content/javascript'

defineProps<{ completed: LessonId[]; storageWarning: boolean }>()
const emit = defineEmits<{ toggleComplete: [id: LessonId] }>()
const expected = { id: javascript.slug, version: javascript.version }

function toggleComplete(id: string) {
  const lesson = lessonIds.find((lesson) => lesson === id)
  if (lesson) emit('toggleComplete', lesson)
}
</script>

<template>
  <CourseClassroom
    :content="javascriptContent"
    :expected="expected"
    :completed="completed"
    :storage-warning="storageWarning"
    track-completion
    @toggle-complete="toggleComplete"
  />
</template>
