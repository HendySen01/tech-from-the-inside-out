<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { InlineContent } from '../../shared/teaching/schema'
import RichText from '../teaching/RichText.vue'
import { formatParagraph, parseParagraph } from './paragraph-text'

const props = defineProps<{
  label: string
  parts: InlineContent[]
  readonly: boolean
}>()
const emit = defineEmits<{ change: [parts: InlineContent[]] }>()
const original = props.parts
const text = ref(formatParagraph(original))
const preview = computed(() => parseParagraph(text.value, original))

watch(
  () => props.parts,
  (parts) => {
    if (JSON.stringify(parts) !== JSON.stringify(preview.value))
      text.value = formatParagraph(parts)
  },
)

function edit(event: Event) {
  text.value = (event.target as HTMLTextAreaElement).value
  emit('change', preview.value)
}
</script>

<template>
  <div class="studio-paragraph">
    <label>
      {{ label }}
      <textarea rows="3" :value="text" :readonly="readonly" @input="edit" />
    </label>
    <div class="studio-inline-preview" :aria-label="label + '预览'">
      <RichText :parts="preview" />
    </div>
  </div>
</template>
