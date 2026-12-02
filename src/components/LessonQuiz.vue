<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { quizIds, quizzes } from '../../shared/learning'
import type { BlockOf, LessonAddress } from '../../shared/teaching/schema'
import { useLearningScope } from '../preview/learning-scope'
import { localActivityKey, workspaceLesson } from '../teaching/activity'
import LessonCode from '../teaching/LessonCode.vue'
import LessonDisclosure from '../teaching/LessonDisclosure.vue'

const props = defineProps<{
  block: BlockOf<'quiz' | 'prediction'>
  address: LessonAddress
}>()
const { storageKey, sync, transient, feedbackHeaders, feedbackUrl } =
  useLearningScope()
const lesson = workspaceLesson(props.address)
const question = quizIds.find(
  (id) => id === props.block.questionId && lesson === quizzes[id].lesson,
)
const account = question ? sync : undefined
const key = storageKey(
  question
    ? `answers.v1.${question}`
    : localActivityKey(props.address, 'quiz', props.block.questionId),
)
const local = ref('')
const storageWarning = ref(false)
if (!account && !transient) {
  try {
    const saved = localStorage.getItem(key)
    local.value =
      props.block.options.find(
        ({ id, label }) => (question ? label : id) === saved,
      )?.id ?? ''
  } catch {
    storageWarning.value = true
  }
}

const answer = computed(() => {
  if (!account || !question) return local.value
  const state = account.current(`answer:${question}`)
  return state?.kind === 'answer' ? (state.choice ?? '') : ''
})
const history = computed(() =>
  question ? account?.history.value[question] : undefined,
)
const feedback = ref<
  'none' | 'pending' | 'correct' | 'incorrect' | 'unavailable'
>('none')
const retry = ref(0)
const feedbackText = computed(() => {
  switch (feedback.value) {
    case 'correct':
      return props.block.correctFeedback
    case 'incorrect':
      return props.block.hint
    case 'pending':
      return '正在查看反馈…'
    case 'unavailable':
      return '作答已保留，反馈暂时不可用。'
    default:
      return props.block.type === 'prediction' && props.block.guidance
        ? props.block.guidance
        : '选择后显示反馈。'
  }
})

watch(
  [answer, retry],
  async ([choice], _, onCleanup) => {
    if (!choice) {
      feedback.value = 'none'
      return
    }
    const pending = new AbortController()
    onCleanup(() => pending.abort())
    feedback.value = 'pending'
    const query = new URLSearchParams({
      course: props.address.course.id,
      version: String(props.address.course.version),
      question: props.block.questionId,
      choice,
    })
    if (props.address.released) query.set('lesson', props.address.lessonId)
    try {
      const response = await fetch(
        feedbackUrl?.(query) ?? `/api/lesson-feedback?${query}`,
        {
          signal: pending.signal,
          headers: feedbackHeaders?.(),
        },
      )
      if (!response.ok) throw new Error('Feedback unavailable.')
      const { correct } = await response.json()
      if (typeof correct !== 'boolean') throw new Error('Invalid feedback.')
      if (!pending.signal.aborted)
        feedback.value = correct ? 'correct' : 'incorrect'
    } catch {
      if (!pending.signal.aborted) feedback.value = 'unavailable'
    }
  },
  { immediate: true },
)

function setAnswer(id: string) {
  if (account && question && lesson) {
    account.set({ kind: 'answer', question, choice: id || null })
    if (account.ready.value)
      account.set({ kind: 'position', target: { page: 'classroom', lesson } })
    return
  }
  local.value = id
  if (transient) return
  try {
    const current = props.block.options.find((option) => option.id === id)
    if (current)
      localStorage.setItem(key, question ? current.label : current.id)
    else localStorage.removeItem(key)
    storageWarning.value = false
  } catch {
    storageWarning.value = true
  }
}
</script>

<template>
  <h2>{{ block.title }}</h2>
  <div class="lesson-question">
    <LessonCode v-if="block.type === 'prediction'" :sample="block.sample" />
    <fieldset class="quiz">
      <legend>{{ block.question }}</legend>
      <label
        v-for="option in block.options"
        :key="option.id"
        class="quiz-option"
      >
        <input
          type="radio"
          :name="block.questionId"
          :value="option.label"
          :checked="answer === option.id"
          @change="setAnswer(option.id)"
        />
        <span>{{ option.label }}</span>
      </label>
    </fieldset>
    <p
      class="quiz-feedback"
      :class="{
        correct: feedback === 'correct',
        incorrect: feedback === 'incorrect',
      }"
      role="status"
    >
      {{ feedbackText }}
    </p>
    <LessonDisclosure :content="block.analysis" />
    <button
      type="button"
      class="button"
      :disabled="!answer"
      @click="setAnswer('')"
    >
      重做题目
    </button>
    <button
      v-if="feedback === 'unavailable'"
      type="button"
      class="button"
      @click="retry += 1"
    >
      重试反馈
    </button>
    <details v-if="history?.first" class="explanation quiz-history">
      <summary>答题记录 · {{ history.recent[0]?.number }} 次</summary>
      <p>
        首次 {{ history.first.score }} / 1 · 最近
        {{ history.recent[0]?.score }} / 1
      </p>
      <ol aria-label="最近答题记录">
        <li v-for="attempt in history.recent" :key="attempt.number">
          第 {{ attempt.number }} 次 ·
          {{ block.options.find(({ id }) => id === attempt.choice)?.label }} ·
          {{ attempt.score }} / 1
        </li>
      </ol>
    </details>
    <p v-if="storageWarning" class="muted" role="status">
      此浏览器无法保存答案，当前页面仍保留作答。
    </p>
  </div>
</template>
