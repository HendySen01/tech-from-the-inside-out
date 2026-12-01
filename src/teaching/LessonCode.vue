<script setup lang="ts">
import type { CodeSample } from '../../shared/teaching/schema'
defineProps<{ sample: CodeSample }>()
</script>

<template>
  <pre
    class="mini-code"
    tabindex="0"
  ><code :data-language="sample.language">{{ sample.source }}</code></pre>
</template>
