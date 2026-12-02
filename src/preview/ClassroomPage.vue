<script setup lang="ts">
import { computed } from 'vue'
import { javascript } from '../../shared/javascript'
import { javascriptOutlineLessons } from '../../shared/javascript-outline'
import { lessonIds, type LessonId } from '../../shared/learning'
import CourseClassroom from '../teaching/CourseClassroom.vue'
import { javascriptContent } from '../teaching/content/javascript'
import {
  withOfficialReleases,
  type OfficialRelease,
} from '../../shared/teaching/releases'
import { useLearningScope } from './learning-scope'

const props = defineProps<{
  completed: LessonId[]
  storageWarning: boolean
  releases: OfficialRelease[]
  previewLessonIds: string[]
}>()
const content = computed(() =>
  withOfficialReleases(javascriptContent, props.releases),
)
const releases = computed(() =>
  Object.fromEntries(
    props.releases.map(({ version, lesson }) => [lesson.id, version]),
  ),
)
const emit = defineEmits<{
  toggleComplete: [id: LessonId]
  lessonChange: [id: LessonId]
}>()
const expected = { id: javascript.slug, version: javascript.version }
const lessonNumbers = Object.fromEntries(
  javascriptOutlineLessons.map(({ id, number }) => [id, number]),
)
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
    :content="content"
    :released-versions="releases"
    :lesson-numbers="lessonNumbers"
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
