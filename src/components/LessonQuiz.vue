<script setup lang="ts">
import { computed, ref } from 'vue'
import { quizzes, type QuizId } from '../../shared/learning'
import { useLearningScope } from '../preview/learning-scope'

const props = defineProps<{
  id: QuizId
  question: string
  feedback: string
  hint: string
  explanation: string
  code?: string
}>()
const { storageKey, sync } = useLearningScope()
const quiz = quizzes[props.id]
const key = storageKey(`answers.v1.${props.id}`)
const guestAnswer = ref('')
const correct = quiz.options.find(({ id }) => id === quiz.correct)?.label
const storageWarning = ref(false)
if (!sync) {
  try {
    const saved = localStorage.getItem(key)
    if (quiz.options.some(({ label }) => label === saved))
      guestAnswer.value = saved ?? ''
  } catch {
    storageWarning.value = true
  }
}

const answer = computed(() => {
  if (!sync) return guestAnswer.value
  const change = sync.current(`answer:${props.id}`)
  return change?.kind === 'answer'
    ? (quiz.options.find(({ id }) => id === change.choice)?.label ?? '')
    : ''
})
const history = computed(() => sync?.history.value[props.id])

function setAnswer(value: string) {
  if (sync) {
    const choice = quiz.options.find(({ label }) => label === value)?.id ?? null
    sync.set({ kind: 'answer', question: props.id, choice })
    if (sync.ready.value)
      sync.set({
        kind: 'position',
        target: { page: 'classroom', lesson: quiz.lesson },
      })
    return
  }
  guestAnswer.value = value
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
    storageWarning.value = false
  } catch {
    storageWarning.value = true
  }
}
</script>

<template>
  <div class="lesson-question">
    <pre
      v-if="code"
      class="mini-code"
      tabindex="0"
    ><code>{{ code }}</code></pre>
    <fieldset class="quiz">
      <legend>{{ question }}</legend>
      <label
        v-for="option in quiz.options"
        :key="option.id"
        class="quiz-option"
      >
        <input
          type="radio"
          :name="id"
          :value="option.label"
          :checked="answer === option.label"
          @change="setAnswer(option.label)"
        />
        <span>{{ option.label }}</span>
      </label>
    </fieldset>
    <p
      class="quiz-feedback"
      :class="{
        correct: answer === correct,
        incorrect: answer && answer !== correct,
      }"
      role="status"
    >
      {{ answer === correct ? feedback : answer ? hint : '选择后显示反馈。' }}
    </p>
    <details class="explanation">
      <summary>查看解析</summary>
      <p>{{ explanation }}</p>
    </details>
    <button
      type="button"
      class="button"
      :disabled="!answer"
      @click="setAnswer('')"
    >
      重做题目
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
          {{ quiz.options.find(({ id }) => id === attempt.choice)?.label }} ·
          {{ attempt.score }} / 1
        </li>
      </ol>
    </details>
    <p v-if="storageWarning" class="muted" role="status">
      此浏览器无法保存答案，当前页面仍保留作答。
    </p>
  </div>
</template>
