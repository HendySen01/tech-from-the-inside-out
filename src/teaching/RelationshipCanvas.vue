<script setup lang="ts">
import { computed, useId } from 'vue'
import {
  displayValue,
  type ConfiguredGraph,
  type LabFrame,
  type LabScenario,
} from '../../shared/teaching/configured-lab'

const props = defineProps<{
  graph: ConfiguredGraph
  scene: NonNullable<LabScenario['scene']>
  frame: LabFrame
}>()
const id = useId()
const width = 336
const card = 94
const nodes = computed(
  () => new Map(props.graph.nodes.map((node) => [node.id, node])),
)
const activePath = computed(() => {
  const path = props.frame.path ?? []
  return new Set(path.slice(1).map((to, i) => path[i] + '>' + to))
})
const geometry = computed(() => {
  const groups = new Map(
    props.scene.groups.map((group) => [group.container, group.members]),
  )
  const rows = Math.max(...props.scene.columns.map((column) => column.length))
  const rowHeight = props.scene.groups.some((group) => group.members.length > 1)
    ? 120
    : 94
  const height = rows * rowHeight + 12
  const gap = (width - 8 - card) / (props.scene.columns.length - 1)
  const points = new Map<
    string,
    { x: number; y: number; width: number; height: number }
  >()
  const columns = props.scene.columns.flatMap((column, ci) =>
    column.map((key, ri) => {
      const x = 4 + gap * ci
      const center = (height / column.length) * (ri + 0.5)
      const members = groups.get(key) ?? []
      const h = members.length ? 46 + 32 * members.length : 43
      const y = center - h / 2
      const position = { x, y, width: card, height: h }
      points.set(key, position)
      const children = members.map((member, index) => {
        const box = {
          x: x + 7,
          y: y + 42 + 32 * index,
          width: card - 14,
          height: 28,
        }
        points.set(member, box)
        return { node: nodes.value.get(member)!, ...box }
      })
      return { node: nodes.value.get(key)!, ...position, children }
    }),
  )
  const edges = props.graph.edges.flatMap((edge) => {
    if (groups.get(edge.from)?.includes(edge.to)) return []
    const from = points.get(edge.from)!
    const to = points.get(edge.to)!
    const y1 = from.y + from.height / 2
    const y2 = to.y + to.height / 2
    if (from.x === to.x) {
      const side = from.x + from.width > width - 20 ? -1 : 1
      const x = side === 1 ? from.x + from.width : from.x
      const bend = x + 16 * side
      return [
        {
          ...edge,
          d: `M ${x} ${y1} C ${bend} ${y1}, ${bend} ${y2}, ${x + 4 * side} ${y2}`,
        },
      ]
    }
    const leftward = from.x > to.x
    const x1 = leftward ? from.x : from.x + from.width
    const x2 = leftward ? to.x + to.width + 4 : to.x - 4
    const mid = (x1 + x2) / 2
    return [
      { ...edge, d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}` },
    ]
  })
  return { height, columns, edges }
})

function value(id: string) {
  return props.frame.values.has(id)
    ? displayValue(props.frame.values.get(id))
    : '—'
}
const captions: Partial<
  Record<ConfiguredGraph['nodes'][number]['kind'], string>
> = {
  function: '函数对象',
  environment: '词法环境',
  variable: '变量',
  object: '对象',
  result: '结果',
  argument: '实参',
  parameter: '形参',
}
const visible = (id: string) => props.frame.visible?.has(id) ?? true
const shown = computed(() =>
  geometry.value.columns.filter(({ node }) => visible(node.id)),
)
const edges = computed(() =>
  geometry.value.edges.filter(({ from, to }) => visible(from) && visible(to)),
)
</script>

<template>
  <div class="relationship-canvas">
    <svg
      :viewBox="`0 0 ${width} ${geometry.height}`"
      role="img"
      :aria-labelledby="id + '-title ' + id + '-desc'"
    >
      <title :id="id + '-title'">程序状态与访问路径</title>
      <desc :id="id + '-desc'">
        {{
          graph.edges
            .filter(({ from, to }) => visible(from) && visible(to))
            .map(
              (edge) =>
                nodes.get(edge.from)?.label + ' → ' + nodes.get(edge.to)?.label,
            )
            .join('；')
        }}。{{
          graph.nodes
            .filter((node) => visible(node.id) && frame.values.has(node.id))
            .map((node) => node.label + ' = ' + value(node.id))
            .join('；')
        }}。{{ frame.label }}
      </desc>
      <defs>
        <marker
          v-for="state in ['rest', 'active']"
          :id="id + '-' + state"
          :key="state"
          viewBox="0 0 8 8"
          refX="7"
          refY="4"
          markerWidth="7"
          markerHeight="7"
          orient="auto"
          markerUnits="userSpaceOnUse"
        >
          <path d="M0 0 L8 4 L0 8 Z" :class="'tip-' + state" />
        </marker>
      </defs>
      <path
        v-for="edge in edges"
        :key="edge.from + '>' + edge.to"
        :data-edge="edge.from + '>' + edge.to"
        :data-active="activePath.has(edge.from + '>' + edge.to)"
        :d="edge.d"
        class="relationship-edge"
        :marker-end="`url(#${id}-${activePath.has(edge.from + '>' + edge.to) ? 'active' : 'rest'})`"
      />
      <g
        v-for="{ node, x, y, width, height, children } in shown"
        :key="node.id"
        :data-node="node.id"
        :data-kind="node.kind"
        :data-active="frame.focus.includes(node.id)"
      >
        <rect
          :x="x"
          :y="y"
          :width="width"
          :height="height"
          rx="8"
          :class="children.length ? 'container-boundary' : 'relationship-node'"
        />
        <text :x="x + width / 2" :y="y + 17" class="node-label">
          {{ node.label }}
        </text>
        <text :x="x + width / 2" :y="y + 34" class="node-type">
          {{ captions[node.kind] ?? ''
          }}{{ frame.values.has(node.id) ? ' = ' + value(node.id) : '' }}
        </text>
        <g
          v-for="child in children.filter((child) => visible(child.node.id))"
          :key="child.node.id"
          :data-node="child.node.id"
          :data-kind="child.node.kind"
          :data-active="frame.focus.includes(child.node.id)"
        >
          <rect
            :x="child.x"
            :y="child.y"
            :width="child.width"
            :height="child.height"
            rx="5"
            class="relationship-binding"
          />
          <text
            :x="child.x + child.width / 2"
            :y="child.y + 18"
            class="node-label binding-value"
          >
            {{ child.node.label }} = {{ value(child.node.id) }}
          </text>
        </g>
      </g>
    </svg>
  </div>
</template>

<style scoped>
.relationship-canvas {
  border: 1px solid var(--color-border);
  border-radius: 0.75rem;
  background: color-mix(in srgb, var(--color-surface) 84%, #111321);
  min-width: 0;
  align-self: start;
}
svg {
  display: block;
  width: 100%;
  max-width: 32rem;
  margin-inline: auto;
  padding: 0.35rem;
}
.relationship-edge {
  fill: none;
  stroke: #76758e;
  stroke-width: 1.55;
}
.tip-rest {
  fill: #76758e;
}
.tip-active {
  fill: #b5a7ff;
}
.relationship-edge[data-active='true'] {
  stroke: #b5a7ff;
  stroke-width: 3;
}
.relationship-node,
.container-boundary,
.relationship-binding {
  fill: #202230;
  stroke: #55536c;
  stroke-width: 1.2;
  transition:
    fill 130ms ease,
    stroke 130ms ease;
}
.container-boundary {
  fill: #1a1b29;
  stroke-dasharray: 3 2;
}
.relationship-binding {
  fill: #27273b;
}
[data-active='true']
  > :is(.relationship-node, .container-boundary, .relationship-binding) {
  fill: #343053;
  stroke: #b5a7ff;
  stroke-width: 1.8;
}
.node-label,
.node-type {
  text-anchor: middle;
  font-family: inherit;
}
.node-label {
  fill: #f4f1ff;
  font-size: 14px;
  font-weight: 700;
}
.node-type {
  fill: #c1bed2;
  font-size: 11px;
}
.binding-value {
  font-family: var(--font-mono, monospace);
  font-size: 12px;
}
@media (prefers-reduced-motion: reduce) {
  .relationship-node,
  .container-boundary,
  .relationship-binding {
    transition: none;
  }
}
</style>
