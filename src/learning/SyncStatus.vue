<script setup lang="ts">
import { computed } from 'vue'
import {
  practiceId,
  practices,
  quizzes,
  type LearningChange,
} from '../../shared/learning'
import { presets } from '../../shared/simulation'
import { lessons } from '../preview/lessons'
import type { LearningSync } from './sync'

const props = defineProps<{ sync: LearningSync; legacy: LearningChange[] }>()
const {
  ready,
  queue,
  offline,
  unavailable,
  validationError,
  storageError,
  conflicts,
  records,
  importStatus,
  importing,
  recovery,
} = props.sync
const status = computed(() => {
  if (storageError.value)
    return '浏览器无法完整保留待同步内容，请保持此页面打开。'
  if (validationError.value) return '输入含有无法保存的字符，请检查后重试。'
  if (unavailable.value) return '保存请求未获确认，编辑仍保留在本机。'
  if (offline.value) return '暂时无法连接，待同步编辑已保留在本机。'
  if (conflicts.value.length) return '云端有更新，请选择要保留的版本。'
  if (!ready.value) return '正在读取学习记录…'
  if (queue.value.length) return '正在同步学习记录…'
  if (recovery.value.length) return '此浏览器有待恢复的草稿。'
  return '学习记录已同步'
})

function describe(change: LearningChange | undefined) {
  if (!change) return ''
  switch (change.kind) {
    case 'coding-challenge':
      return '编程练习 · ' + change.block
    case 'draft':
      return `${presets[change.preset].title}的代码草稿`
    case 'practice': {
      const practice = change.practice ?? practiceId
      const lesson = lessons.find(({ id }) => id === practices[practice])
      return practice === practiceId
        ? '独立实践答案'
        : `${lesson?.title}的实践草稿`
    }
    case 'answer': {
      const question = quizzes[change.question]
      const lesson = lessons.find(({ id }) => id === question.lesson)
      return `${lesson?.title} · ${question.title}`
    }
    case 'completion':
      return lessons.find(({ id }) => id === change.lesson)?.title
    case 'experiment':
      return `${presets[change.preset].title}的实验记录`
    case 'position':
      return '最近学习位置'
  }
}

function summary(change: LearningChange | undefined) {
  if (!change) return '暂无记录'
  switch (change.kind) {
    case 'coding-challenge':
      return change.progress.source
    case 'draft':
    case 'practice':
      return change.text ?? '已恢复预设'
    case 'answer':
      return (
        quizzes[change.question].options.find(({ id }) => id === change.choice)
          ?.label ?? '已清空作答'
      )
    case 'completion':
      return change.done ? '已标记完成' : '未完成'
    case 'experiment':
      return presets[change.preset].title
    case 'position':
      return change.target.page
  }
}
</script>

<template>
  <section class="learning-sync" aria-label="学习同步">
    <div class="learning-sync-line">
      <span role="status">{{ status }}</span>
      <button
        v-if="offline || unavailable"
        class="button"
        type="button"
        @click="sync.retry"
      >
        立即重试
      </button>
      <button
        v-if="recovery.length"
        class="button"
        type="button"
        @click="sync.recoverDrafts"
      >
        恢复本机待同步草稿
      </button>
      <button
        v-if="legacy.length"
        class="button"
        type="button"
        :disabled="!ready || importing"
        @click="sync.importLegacy(legacy)"
      >
        导入本机旧记录
      </button>
      <span v-if="importStatus" role="status">{{ importStatus }}</span>
    </div>
    <div v-for="key in conflicts" :key="key" class="learning-conflict">
      <details>
        <summary>{{ describe(sync.current(key)) }} · 比较版本</summary>
        <div class="learning-versions">
          <div>
            <strong>本机编辑</strong>
            <pre>{{ summary(sync.current(key)) }}</pre>
          </div>
          <div>
            <strong>云端版本</strong>
            <pre>{{ summary(records[key]?.change) }}</pre>
          </div>
        </div>
      </details>
      <button class="button" type="button" @click="sync.resolve(key, false)">
        使用云端
      </button>
      <button class="button" type="button" @click="sync.resolve(key, true)">
        保留本机
      </button>
    </div>
  </section>
</template>
