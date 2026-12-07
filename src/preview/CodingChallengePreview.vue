<script setup lang="ts">
import { computed } from 'vue'
import CodingChallenge from '../teaching/CodingChallenge.vue'
import { codingChallengePreviews } from '../teaching/challenges/previews'

const props = defineProps<{ challengeId: string }>()
const current = computed(() =>
  codingChallengePreviews.find(({ id }) => id === props.challengeId),
)
</script>

<template>
  <header class="page-intro lab-intro">
    <p class="eyebrow">开发预览</p>
    <h1 id="project-title">编程练习</h1>
    <a href="/preview/playground">返回代码实验室</a>
  </header>
  <nav class="challenge-nav" aria-label="练习列表">
    <a
      v-for="challenge in codingChallengePreviews"
      :key="challenge.id"
      class="button"
      :class="{ primary: challenge.id === current?.id }"
      :aria-current="challenge.id === current?.id ? 'page' : undefined"
      :href="'/preview/playground?challenge=' + challenge.id"
      >{{ challenge.title }}</a
    >
  </nav>
  <CodingChallenge v-if="current" :key="current.id" :challenge="current" />
  <p v-else>找不到该练习。请从列表选择一项。</p>
</template>

<style scoped>
.challenge-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0 0 14px;
}
</style>
