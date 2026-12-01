<script setup lang="ts">
import type { LessonAnalysis } from '../../shared/teaching/schema'
import LessonCode from './LessonCode.vue'
import RichText from './RichText.vue'
defineProps<{ content: LessonAnalysis }>()
</script>

<template>
  <details class="explanation">
    <summary>{{ content.label }}</summary>
    <LessonCode v-if="content.sample" :sample="content.sample" />
    <p><RichText :parts="content.body" /></p>
  </details>
</template>
