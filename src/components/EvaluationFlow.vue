<script setup lang="ts">
import type { Evaluation } from '../../shared/simulation'

defineProps<{ steps: Evaluation[] }>()
</script>

<template>
  <div
    v-for="{ input, operation, result } in steps"
    :key="input"
    class="evaluation-flow"
  >
    <div>
      <small>输入</small><code>{{ input }}</code>
    </div>
    <div>
      <small>→ 如何求值</small><span>{{ operation }}</span>
    </div>
    <div>
      <small>→ 结果</small><code>{{ result }}</code>
    </div>
  </div>
</template>

<style scoped>
.evaluation-flow {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  margin-block: 6px;
}
.evaluation-flow > div {
  display: grid;
  align-content: start;
  gap: 3px;
  padding: 7px;
  border-radius: 6px;
  background: var(--color-surface);
  font-size: 0.8rem;
  overflow-wrap: anywhere;
}
.evaluation-flow small {
  color: var(--color-text-muted);
}
.evaluation-flow > div:last-child {
  color: var(--color-teal);
}
</style>
