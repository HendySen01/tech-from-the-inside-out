<script setup lang="ts">
import { computed } from 'vue'
import {
  displayValue,
  initialNodeValues,
  type ConfiguredGraph,
  type LabFrame,
} from '../../shared/teaching/configured-lab'

const props = defineProps<{ graph: ConfiguredGraph; frame?: LabFrame }>()
const kinds = {
  category: '分类',
  argument: '实参',
  parameter: '形参',
  variable: '变量',
  object: '对象',
  function: '函数对象',
  environment: '词法环境',
  result: '结果',
}
const values = computed(
  () => props.frame?.values ?? initialNodeValues(props.graph),
)
const labels = computed(
  () => new Map(props.graph.nodes.map(({ id, label }) => [id, label])),
)
const tree = computed(() => {
  const { nodes, edges, layout } = props.graph
  if (layout !== 'tree') return []
  const rows: {
    node: ConfiguredGraph['nodes'][number]
    depth: number
    relation?: string
  }[] = []
  const visit = (id: string, depth: number, relation?: string) => {
    const node = nodes.find((node) => node.id === id)
    if (!node) return
    rows.push({ node, depth, relation })
    edges
      .filter(({ from }) => from === id)
      .forEach(({ to, label }) => visit(to, depth + 1, label))
  }
  const root = nodes.find(({ id }) => !edges.some(({ to }) => to === id))
  if (root) visit(root.id, 0)
  return rows
})
</script>

<template>
  <ol
    v-if="graph.layout === 'tree'"
    class="configured-tree"
    aria-label="分类树"
  >
    <li
      v-for="{ node, depth, relation } in tree"
      :key="node.id"
      :data-node="node.id"
      :class="{ 'tree-active': frame?.focus.includes(node.id) }"
      :style="{ '--depth': Math.min(depth, 5) }"
      :aria-label="`${node.label}，第 ${depth + 1} 层`"
    >
      <span v-if="depth" class="tree-branch" aria-hidden="true">↳</span>
      <strong>{{ node.label }}</strong>
      <span v-if="relation" class="muted">{{ relation }}</span>
      <code v-if="values.has(node.id)">{{
        displayValue(values.get(node.id))
      }}</code>
      <span v-if="frame?.focus.includes(node.id)" class="active-label"
        >当前步骤</span
      >
    </li>
  </ol>
  <div v-else class="configured-relations" aria-label="状态与关系">
    <ul class="state-nodes" aria-label="节点状态">
      <li
        v-for="node in graph.nodes"
        :key="node.id"
        :data-node="node.id"
        :class="{ 'state-active': frame?.focus.includes(node.id) }"
      >
        <span class="muted">{{ kinds[node.kind] }}</span>
        <strong>{{ node.label }}</strong>
        <code v-if="values.has(node.id)">{{
          displayValue(values.get(node.id))
        }}</code>
        <span
          v-else-if="
            frame && node.kind !== 'category' && node.kind !== 'object'
          "
          class="muted"
          >尚未赋值</span
        >
        <span v-if="frame?.focus.includes(node.id)" class="active-label"
          >当前步骤</span
        >
      </li>
    </ul>
    <ul v-if="graph.edges.length" class="state-edges" aria-label="节点连线">
      <li
        v-for="edge in graph.edges"
        :key="`${edge.from}-${edge.to}`"
        :class="{
          'edge-active':
            frame?.focus.includes(edge.from) && frame.focus.includes(edge.to),
        }"
      >
        <span>{{ labels.get(edge.from) }}</span>
        <span class="edge-arrow" aria-hidden="true">→</span>
        <span class="sr-only">指向</span>
        <span>{{ labels.get(edge.to) }}</span>
        <small v-if="edge.label" class="muted">{{ edge.label }}</small>
        <span
          v-if="
            frame?.focus.includes(edge.from) && frame.focus.includes(edge.to)
          "
          class="active-label"
          >当前路径</span
        >
      </li>
    </ul>
  </div>
</template>

<style scoped>
.configured-tree,
.state-nodes,
.state-edges {
  list-style: none;
  margin: 0;
  padding: 0;
}
.configured-tree li,
.state-edges li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.4rem 0.65rem;
  padding: 0.35rem 0;
  overflow-wrap: anywhere;
}
.configured-tree li {
  padding-inline-start: calc(var(--depth) * 0.85rem);
}
.state-nodes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
  gap: 0.5rem;
}
.state-nodes li {
  display: grid;
  align-content: start;
  gap: 0.2rem;
  min-width: 0;
  padding: 0.5rem 0.65rem;
  border: 1px solid var(--color-border);
  border-radius: 0.45rem;
  overflow-wrap: anywhere;
}
.state-nodes li.state-active {
  border-color: var(--color-accent);
}
.state-edges {
  margin-block-start: 0.6rem;
}
.configured-tree .tree-active,
.state-edges .edge-active {
  background: color-mix(in srgb, var(--color-accent) 12%, transparent);
}
.edge-arrow,
.active-label,
.tree-branch {
  color: var(--color-accent);
}
.muted,
.active-label {
  font-size: 0.85em;
}
.muted {
  color: var(--color-text-muted);
}
</style>
