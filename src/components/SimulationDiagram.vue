<script setup lang="ts">
import { computed } from 'vue'
import type { Frame } from '../../shared/simulation'
import MemoryDiagram from './MemoryDiagram.vue'
import ObjectStateDiagram from './ObjectStateDiagram.vue'
import EvaluationFlow from './EvaluationFlow.vue'

const props = defineProps<{ frame?: Frame; previous?: Frame }>()
const state = computed(() =>
  props.frame && 'state' in props.frame ? props.frame.state : undefined,
)
const priorState = computed(() =>
  props.previous && 'state' in props.previous
    ? props.previous.state
    : undefined,
)
const headings = {
  stack: '调用栈 · 栈顶在上',
  scope: '作用域链 · 从内向外',
  values: '当前观察值',
  evaluation: '运算过程',
}
</script>

<template>
  <MemoryDiagram
    v-if="!state"
    :frame="frame && 'objects' in frame ? frame : undefined"
    :previous="previous && 'objects' in previous ? previous : undefined"
  />
  <ObjectStateDiagram
    v-else-if="state.kind === 'graph'"
    :graph="state"
    :previous="priorState?.kind === 'graph' ? priorState : undefined"
  />
  <div
    v-else
    class="execution-diagram"
    role="group"
    :aria-label="headings[state.kind]"
  >
    <p class="execution-heading">
      {{ headings[state.kind] }}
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
    <ol v-else-if="state.kind === 'scope'" class="execution-list">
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
    <EvaluationFlow
      v-else-if="state.kind === 'evaluation'"
      :steps="state.steps"
    />
    <dl v-else class="execution-values">
      <div v-for="{ name, value } in state.entries" :key="name">
        <dt>
          <code>{{ name }}</code>
        </dt>
        <dd>
          <code>{{ value }}</code>
        </dd>
      </div>
    </dl>
  </div>
</template>
