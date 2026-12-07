<script setup lang="ts">
import type { ConsoleEntry } from '../javascript-runner-protocol'

defineProps<{ entries: ConsoleEntry[]; truncated: boolean; status: string }>()
</script>

<template>
  <div class="console-body javascript-console">
    <p class="javascript-status" role="status">{{ status }}</p>
    <p v-for="(entry, index) in entries" :key="index" class="javascript-entry">
      <strong>{{ entry.level }}</strong> {{ entry.text }}
    </p>
    <p v-if="truncated">已达到输出上限，其余输出已省略。</p>
  </div>
</template>
