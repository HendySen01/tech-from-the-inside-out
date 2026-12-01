<script setup lang="ts">
import { computed } from 'vue'
import type { Frame } from '../../shared/simulation'
import MemoryDiagram from './MemoryDiagram.vue'

const props = defineProps<{ frame?: Frame; previous?: Frame }>()
const state = computed(() =>
  props.frame && 'state' in props.frame ? props.frame.state : undefined,
)
</script>

<template>
  <MemoryDiagram
    v-if="!state"
    :frame="frame && 'objects' in frame ? frame : undefined"
    :previous="previous && 'objects' in previous ? previous : undefined"
  />
  <div
    v-else
    class="execution-diagram"
    :aria-label="state.kind === 'stack' ? '调用栈' : '作用域链'"
  >
    <p class="execution-heading">
      {{ state.kind === 'stack' ? '调用栈 · 栈顶在上' : '作用域链 · 从内向外' }}
    </p>
    <ol v-if="state.kind === 'stack'" class="execution-list">
      <li
        v-for="(entry, index) in state.frames"
        :key="index"
        :class="{ 'execution-active': index === 0 }"
      >
        <code>{{ entry.name }}</code>
        <small>{{ index === 0 ? '正在执行' : '等待返回' }}</small>
        <div v-if="entry.bindings?.length" class="execution-bindings">
          <code v-for="{ name, value } in entry.bindings" :key="name"
            >{{ name }} = {{ value }}</code
          >
        </div>
      </li>
    </ol>
    <ol v-else class="execution-list">
      <li
        v-for="(scope, index) in state.scopes"
        :key="scope.name"
        :class="{ 'execution-active': index === (state.lookup?.index ?? 0) }"
      >
        <strong>{{ scope.name }}</strong>
        <small v-if="state.lookup?.index === index">
          {{
            state.lookup.found
              ? `找到 ${state.lookup.name}`
              : `未找到 ${state.lookup.name}`
          }}
        </small>
        <div class="execution-bindings">
          <code v-for="{ name, value } in scope.bindings" :key="name"
            >{{ name }} = {{ value }}</code
          >
        </div>
      </li>
    </ol>
  </div>
</template>
