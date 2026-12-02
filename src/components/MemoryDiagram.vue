<script setup lang="ts">
import { computed, useId } from 'vue'
import type { MemoryFrame } from '../../shared/simulation'

const props = defineProps<{ frame?: MemoryFrame; previous?: MemoryFrame }>()
const arrowId = useId()
const slots = { A: 34, B: 102, C: 34, D: 102 }
const bindings = computed(() =>
  props.frame ? { a: props.frame.a, b: props.frame.b } : null,
)
const nested = computed(() => props.frame?.objects.some(({ id }) => id === 'C'))

const links = computed(() => {
  if (!bindings.value || !props.frame) return []
  const bindingLinks = Object.entries(bindings.value).flatMap(
    ([name, value]) => {
      if (typeof value !== 'string') return []
      const start = name === 'a' ? 34 : 102
      return [
        {
          name,
          path: `M 200 ${start} C 270 ${start} 290 ${slots[value]} 356 ${slots[value]}`,
          violet: value === 'B',
        },
      ]
    },
  )
  const propertyLinks = props.frame.objects.flatMap(({ id, meta }) =>
    meta
      ? [
          {
            name: id,
            path: `M 600 ${slots[id]} C 670 ${slots[id]} 690 ${slots[meta]} 756 ${slots[meta]}`,
            violet: meta === 'D',
          },
        ]
      : [],
  )
  return [...bindingLinks, ...propertyLinks]
})

function changed(object: MemoryFrame['objects'][number]) {
  const previous = props.previous?.objects.find(({ id }) => id === object.id)
  return previous !== undefined && previous.count !== object.count
}

const incoming = computed(
  () =>
    props.frame?.objects.map(({ id }) => ({
      id,
      count:
        Object.values(bindings.value ?? {}).filter((value) => value === id)
          .length +
        (props.frame?.objects.filter(({ meta }) => meta === id).length ?? 0),
    })) ?? [],
)
</script>

<template>
  <div class="memory-diagram">
    <template v-if="bindings && frame">
      <div class="memory-headings" :class="{ 'has-nested': nested }">
        <span>变量绑定</span>
        <span v-if="frame.objects.length">对象身份</span>
        <span v-if="nested">嵌套对象</span>
      </div>
      <div
        class="memory-canvas"
        :class="{ 'has-nested': nested, 'has-objects': frame.objects.length }"
      >
        <svg
          v-if="links.length"
          :viewBox="nested ? '0 0 1000 136' : '0 0 600 136'"
          preserveAspectRatio="none"
          class="memory-edges"
          aria-hidden="true"
        >
          <defs>
            <marker
              :id="arrowId"
              viewBox="0 0 12 12"
              refX="10"
              refY="6"
              markerWidth="8"
              markerHeight="8"
              orient="auto"
            >
              <path
                d="M 2 2 L 10 6 L 2 10"
                fill="none"
                stroke="context-stroke"
                stroke-width="1.5"
              />
            </marker>
          </defs>
          <path
            v-for="link in links"
            :key="link.name"
            :d="link.path"
            :class="{ violet: link.violet }"
            :marker-end="`url(#${arrowId})`"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <div
          v-for="(value, variable) in bindings"
          :key="variable"
          class="memory-binding"
          :class="[
            `binding-${variable}`,
            { 'state-changed': previous && previous[variable] !== value },
          ]"
        >
          <code>{{ variable }}</code>
          <small v-if="typeof value === 'string'">→ 对象 {{ value }}</small>
          <small v-else-if="value === null">未绑定</small>
          <strong v-else class="memory-value mono">{{ value }}</strong>
          <small v-if="frame.access?.read?.includes(variable)">读取</small>
          <small v-if="frame.access?.write === variable">写入</small>
        </div>
        <div
          v-for="object in frame.objects"
          :key="object.id"
          class="memory-object"
          :class="[
            `object-${object.id}`,
            {
              violet: object.id === 'B' || object.id === 'D',
              'state-changed': changed(object),
            },
          ]"
        >
          <span>对象 {{ object.id }}</span>
          <code v-if="object.meta">meta → {{ object.meta }}</code>
          <code v-else
            >count <strong>{{ object.count }}</strong></code
          >
          <small v-if="changed(object)" class="state-label">属性已更新</small>
          <small
            v-else-if="
              incoming.some(({ id, count }) => id === object.id && count > 1)
            "
            >共享</small
          >
        </div>
      </div>
    </template>
    <p v-else class="diagram-empty">
      运行模拟或单步开始，观察变量的值和引用目标。
    </p>
  </div>
</template>
