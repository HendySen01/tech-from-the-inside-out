<script setup lang="ts">
import { computed } from 'vue'
import type { ExecutionState } from '../../shared/simulation'
import EvaluationFlow from './EvaluationFlow.vue'

type Graph = Extract<ExecutionState, { kind: 'graph' }>
const props = defineProps<{ graph: Graph; previous?: Graph }>()
function entryValue(entry: Graph['bindings'][number]) {
  return 'target' in entry ? entry.target : entry.value
}
function changedBinding(entry: Graph['bindings'][number]) {
  const before = props.previous?.bindings.find(
    ({ name }) => name === entry.name,
  )
  return before && entryValue(before) !== entryValue(entry)
}
const objects = computed(() => {
  const entries = [
    ...props.graph.bindings,
    ...props.graph.objects.flatMap(({ properties }) => properties),
  ]
  return props.graph.objects.map((object) => {
    const old = props.previous?.objects.find(({ id }) => id === object.id)
    return {
      ...object,
      shared:
        entries.filter(
          (entry) => 'target' in entry && entry.target === object.id,
        ).length > 1,
      status: old
        ? JSON.stringify(old.properties) === JSON.stringify(object.properties)
          ? ''
          : '属性已更新'
        : '新建',
    }
  })
})
</script>

<template>
  <div
    class="execution-diagram object-state"
    role="group"
    aria-label="变量与对象关系"
  >
    <EvaluationFlow v-if="graph.evaluation" :steps="[graph.evaluation]" />
    <p class="execution-heading">变量当前的值</p>
    <dl class="state-grid">
      <div
        v-for="entry in graph.bindings"
        :key="entry.name"
        :class="{ changed: changedBinding(entry) }"
      >
        <dt>
          <code>{{ entry.name }}</code>
          <small v-if="changedBinding(entry)">已换值</small>
        </dt>
        <dd>
          <code v-if="'target' in entry" class="reference"
            >→ {{ entry.target }}</code
          >
          <code v-else>{{ entry.value }}</code>
        </dd>
      </div>
    </dl>
    <template v-if="objects.length">
      <p class="execution-heading">对象与属性</p>
      <ul class="state-grid object-grid">
        <li
          v-for="object in objects"
          :key="object.id"
          :class="{ changed: object.status }"
        >
          <strong class="reference">对象 {{ object.id }}</strong>
          <small v-if="object.status">{{ object.status }}</small>
          <small v-if="object.shared">共享</small>
          <dl>
            <div
              v-for="entry in object.properties"
              :key="entry.name"
              class="state-property"
            >
              <dt>
                <code>{{ entry.name }}</code>
              </dt>
              <dd>
                <code v-if="'target' in entry" class="reference"
                  >→ {{ entry.target }}</code
                >
                <code v-else>{{ entry.value }}</code>
              </dd>
            </div>
          </dl>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.object-state {
  min-width: 0;
}
.state-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 108px), 1fr));
  gap: 6px;
  margin: 0 0 10px;
  padding: 0;
  list-style: none;
}
.state-grid > * {
  min-width: 0;
  padding: 6px 8px;
  border: 1px solid var(--color-line);
  border-radius: 6px;
  background: var(--color-surface);
  overflow-wrap: anywhere;
}
dd,
dl {
  margin: 0;
}
.state-property {
  display: flex;
  flex-wrap: wrap;
  column-gap: 6px;
  font-size: 0.81rem;
}
.reference {
  color: var(--color-teal);
}
.changed {
  border-color: var(--color-accent);
}
small {
  margin-left: 5px;
  color: var(--color-text-muted);
}
</style>
