<script setup lang="ts">
import UiIcon from './UiIcon.vue'

defineProps<{ done: boolean }>()
defineEmits<{ toggle: [] }>()
</script>

<template>
  <button
    type="button"
    class="button completion-button"
    :aria-pressed="done"
    @click="$emit('toggle')"
  >
    <UiIcon name="check" />{{ done ? '已完成 · 点击撤销' : '标记为已完成' }}
  </button>
</template>
