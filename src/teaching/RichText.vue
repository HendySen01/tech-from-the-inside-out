<script setup lang="ts">
import type { InlineContent } from '../../shared/teaching/schema'
defineProps<{ parts: InlineContent[] }>()
</script>

<template>
  <template v-for="(part, index) in parts" :key="index"
    ><code v-if="part.kind === 'code'">{{ part.text }}</code
    ><a
      v-else-if="part.kind === 'lesson-link'"
      class="text-link"
      :href="'#' + part.lessonId"
      >{{ part.text }}</a
    ><template v-else>{{ part.text }}</template></template
  >
</template>
