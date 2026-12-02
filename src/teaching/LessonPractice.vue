<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  learningTextLimit,
  practiceId,
  practiceIds,
  practices,
} from '../../shared/learning'
import type { BlockOf, LessonAddress } from '../../shared/teaching/schema'
import { useLearningScope } from '../preview/learning-scope'
import { localActivityKey, workspaceLesson } from './activity'
import LessonCode from './LessonCode.vue'
import LessonDisclosure from './LessonDisclosure.vue'
import RichText from './RichText.vue'

const props = defineProps<{
  block: BlockOf<'practice'>
  address: LessonAddress
}>()
const { storageKey, sync, transient } = useLearningScope()
const lesson = workspaceLesson(props.address)
const activity = practiceIds.find(
  (id) => id === props.block.practiceId && practices[id] === lesson,
)
const legacy = activity === practiceId
const account = activity ? sync : undefined
const field = legacy
  ? 'practice-answer'
  : `${props.address.lessonId}-${props.block.id}-answer`
const promptId = legacy ? 'practice-prompt' : `${field}-prompt`
const localKey = storageKey(
  legacy
    ? `answers.v1.${practiceId}`
    : localActivityKey(props.address, 'practice', props.block.practiceId),
)
const guestPractice = ref('')
const status = ref('')
if (!account && !transient) {
  try {
    guestPractice.value = localStorage.getItem(localKey) ?? ''
    if (guestPractice.value) status.value = '已恢复本机草稿。'
  } catch {
    status.value = '此浏览器无法恢复草稿。'
  }
}
const practice = computed(() => {
  if (!account) return guestPractice.value
  const state = account.current(`practice:${activity}`)
  return state?.kind === 'practice' ? state.text : ''
})

function update(event: Event) {
  const text = (event.target as HTMLTextAreaElement).value
  if (account) {
    account.set(
      legacy
        ? { kind: 'practice', text }
        : { kind: 'practice', practice: activity, text },
    )
    if (account.ready.value && lesson)
      account.set({ kind: 'position', target: { page: 'classroom', lesson } })
    return
  }
  guestPractice.value = text
  if (transient) {
    status.value = text ? '输入仅保留在当前预览。' : ''
    return
  }
  try {
    if (text) localStorage.setItem(localKey, text)
    else localStorage.removeItem(localKey)
    status.value = text ? '草稿已保存到此浏览器。' : '草稿已清空。'
  } catch {
    status.value = '此浏览器无法保存草稿，当前输入仍保留。'
  }
}
</script>

<template>
  <h2>{{ block.title }}</h2>
  <div class="lesson-practice">
    <p :id="promptId"><RichText :parts="block.prompt" /></p>
    <LessonCode v-if="block.sample" :sample="block.sample" />
    <label :for="field">{{ block.responseLabel }}</label>
    <textarea
      :id="field"
      :value="practice"
      :maxlength="account ? learningTextLimit : undefined"
      rows="5"
      spellcheck="false"
      :aria-describedby="promptId"
      @input="update"
    />
    <p v-if="!account" class="muted" role="status">
      {{
        status ||
        (transient ? '输入仅保留在当前预览。' : '输入会保存在此浏览器。')
      }}
    </p>
    <LessonDisclosure v-if="block.analysis" :content="block.analysis" />
  </div>
</template>
