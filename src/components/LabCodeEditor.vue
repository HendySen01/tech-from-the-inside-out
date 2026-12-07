<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{
  id: string
  labelledby: string
  describedby?: string
  source: string
  limit?: number
  line?: number
  plainNumbers?: boolean
}>()
const emit = defineEmits<{ edit: [value: string]; run: [] }>()
const editor = ref<HTMLTextAreaElement>()
const lineNumbers = ref<HTMLElement>()
const scroll = ref(0)
const lines = computed(() => props.source.split('\n').length)

function syncScroll() {
  scroll.value = editor.value?.scrollTop ?? 0
  if (lineNumbers.value) lineNumbers.value.scrollTop = scroll.value
}

function resetScroll() {
  if (editor.value) editor.value.scrollTop = 0
  syncScroll()
}
defineExpose({ resetScroll })
</script>

<template>
  <div class="editor-area">
    <div
      v-if="line"
      class="execution-highlight"
      aria-hidden="true"
      :style="{ '--step-offset': (line - 1) * 25 - scroll + 'px' }"
    />
    <div ref="lineNumbers" class="editor-lines" aria-hidden="true">
      <div v-if="plainNumbers" class="javascript-line-numbers">
        {{ Array.from({ length: lines }, (_, i) => i + 1).join('\n') }}
      </div>
      <template v-else>
        <div
          v-for="number in lines"
          :key="number"
          :class="{ 'current-line': number === line }"
        >
          {{ number }}
        </div>
      </template>
    </div>
    <textarea
      :id="id"
      ref="editor"
      class="lab-code-input"
      :aria-labelledby="labelledby"
      :aria-describedby="describedby"
      :value="source"
      :maxlength="limit"
      spellcheck="false"
      autocomplete="off"
      autocapitalize="off"
      wrap="off"
      @input="emit('edit', ($event.target as HTMLTextAreaElement).value)"
      @scroll="syncScroll"
      @keydown.ctrl.enter.prevent="emit('run')"
      @keydown.meta.enter.prevent="emit('run')"
    />
  </div>
</template>
