<script setup lang="ts">
import type { Frame } from '../preview/simulation'
import UiIcon from './UiIcon.vue'

defineProps<{ frame?: Frame }>()
</script>

<template>
  <div class="memory-diagram">
    <template v-if="frame">
      <div class="memory-column">
        <div class="mono muted">变量绑定</div>
        <div
          v-for="(value, variable) in { a: frame.a, b: frame.b }"
          :key="variable"
          class="memory-binding"
        >
          <code>{{ variable }}</code>
          <span v-if="value === null" class="muted">尚未赋值</span>
          <span v-else-if="typeof value === 'number'" class="memory-value">{{
            value
          }}</span>
          <span v-else class="memory-target" :class="{ violet: value === 'B' }">
            <UiIcon name="arrow" /> 对象 {{ value }}
          </span>
        </div>
      </div>
      <div v-if="frame.objects.length" class="memory-column">
        <div class="mono muted">对象属性</div>
        <div
          v-for="object in frame.objects"
          :key="object.id"
          class="memory-object"
          :class="{ violet: object.id === 'B' }"
        >
          <span>对象 {{ object.id }}</span>
          <code
            >count <strong>{{ object.count }}</strong></code
          >
        </div>
      </div>
    </template>
    <p v-else class="diagram-empty">
      运行模拟或单步开始，观察变量的值和引用目标。
    </p>
  </div>
</template>
