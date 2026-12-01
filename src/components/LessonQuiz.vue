<script setup lang="ts">
import { ref } from 'vue'
import { useLearningScope } from '../preview/learning-scope'

const props = defineProps<{
  id: string
  question: string
  options: string[]
  correct: string
  feedback: string
  hint: string
  explanation: string
  code?: string
}>()
const key = useLearningScope().storageKey(`answers.v1.${props.id}`)
const answer = ref('')
const storageWarning = ref(false)
try {
  const saved = localStorage.getItem(key)
  if (saved !== null && props.options.includes(saved)) answer.value = saved
} catch {
  storageWarning.value = true
}

function setAnswer(value: string) {
  answer.value = value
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
      <label v-for="option in options" :key="option" class="quiz-option">
        <input
          type="radio"
          :name="id"
          :value="option"
          :checked="answer === option"
          @change="setAnswer(option)"
        />
        <span>{{ option }}</span>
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
    <p v-if="storageWarning" class="muted" role="status">
      此浏览器无法保存答案，当前页面仍保留作答。
    </p>
  </div>
</template>
