<script setup lang="ts">
import { useLearningScope } from './learning-scope'
import { computed, ref } from 'vue'
import UiIcon from '../components/UiIcon.vue'
import {
  javascriptOutline,
  javascriptOutlineLessons,
} from '../../shared/javascript-outline'
import type { LearningLesson, LessonId } from './lessons'

const props = defineProps<{
  completed: LessonId[]
  lessons: LearningLesson[]
}>()
const formalLessons = computed(() =>
  props.lessons.filter(({ stage }) => stage === 'formal'),
)
const lessonEdges = computed(() =>
  props.lessons.flatMap(({ id, prerequisites }) =>
    prerequisites.map((from) => ({ from, to: id })),
  ),
)
const selected = ref<LessonId>(formalLessons.value[0].id)
const listMode = ref(false)
const node = computed(
  () =>
    props.lessons.find(({ id }) => id === selected.value) ?? props.lessons[0],
)
const prerequisites = computed(() =>
  props.lessons.filter(({ id }) =>
    lessonEdges.value.some(
      ({ from, to }) => from === id && to === selected.value,
    ),
  ),
)
const subsequent = computed(() =>
  props.lessons.filter(({ id }) =>
    lessonEdges.value.some(
      ({ from, to }) => from === selected.value && to === id,
    ),
  ),
)

const formalCompleted = computed(
  () =>
    formalLessons.value.filter(({ id }) => props.completed.includes(id)).length,
)
const graphHeight = computed(
  () => Math.ceil(formalLessons.value.length / 2) * 110,
)
const nodes = computed(() =>
  formalLessons.value.map((lesson, index) => {
    const row = Math.floor(index / 2)
    const left = index % 2 === row % 2
    return { lesson, x: left ? 120 : 380, y: 55 + row * 110 }
  }),
)
const connections = computed(() =>
  lessonEdges.value.flatMap(({ from, to }) => {
    const start = nodes.value.find(({ lesson }) => lesson.id === from)
    const end = nodes.value.find(({ lesson }) => lesson.id === to)
    if (!start || !end) return []
    const direction = Math.sign(end.x - start.x)
    const path =
      start.y === end.y
        ? `M ${start.x + direction * 70} ${start.y} H ${end.x - direction * 76}`
        : `M ${start.x} ${start.y + 34} V ${end.y - 39}`
    return [{ from, to, path }]
  }),
)
const { pageUrl } = useLearningScope()
const outline = computed(() =>
  javascriptOutline.map(({ title }, index) => ({
    title,
    open:
      index === 0 ||
      javascriptOutlineLessons.some(
        (entry) =>
          entry.moduleIndex === index &&
          formalLessons.value.some(({ id }) => id === entry.id),
      ),
    entries: javascriptOutlineLessons
      .filter(({ moduleIndex }) => moduleIndex === index)
      .map((entry) => ({
        title: entry.title,
        lesson: props.lessons.find(({ id }) => id === entry.id),
      })),
  })),
)
</script>

<template>
  <header class="page-intro">
    <p class="eyebrow"><UiIcon name="paths" /> JAVASCRIPT CURRICULUM</p>
    <h1 id="project-title">学习路线</h1>
    <p>从值与对象开始，沿先修关系学习已开放的课节。</p>
  </header>
  <div class="path-grid">
    <section class="panel path-board" aria-labelledby="path-heading">
      <div class="section-bar">
        <span class="js-mark">JS</span>
        <div>
          <h2 id="path-heading">JavaScript · 已开放正课</h2>
          <p>
            {{ formalCompleted }} / {{ formalLessons.length }} 节正式课已完成
          </p>
        </div>
        <div
          class="segmented path-view-switch"
          role="group"
          aria-label="路线视图"
        >
          <button
            type="button"
            :aria-pressed="!listMode"
            @click="listMode = false"
          >
            路线图
          </button>
          <button
            type="button"
            :aria-pressed="listMode"
            @click="listMode = true"
          >
            列表
          </button>
        </div>
      </div>
      <div
        v-if="!listMode"
        class="path-graph"
        aria-label="知识路线图"
        :style="{ height: graphHeight + 'px' }"
      >
        <svg
          class="path-edges"
          :viewBox="`0 0 500 ${graphHeight}`"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="path-arrow"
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
            v-for="{ from, to, path } in connections"
            :key="`${from}-${to}`"
            :d="path"
            :class="{ 'related-edge': from === selected || to === selected }"
            marker-end="url(#path-arrow)"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <button
          v-for="{ lesson, x, y } in nodes"
          :key="lesson.id"
          type="button"
          class="graph-node"
          :class="`graph-${lesson.id}`"
          :style="{ left: x / 5 + '%', top: y + 'px' }"
          :aria-pressed="selected === lesson.id"
          @click="selected = lesson.id"
        >
          <strong>{{ lesson.title }}</strong>
          <small v-if="completed.includes(lesson.id)"
            ><UiIcon name="check" />已完成</small
          >
          <small v-else>{{ lesson.duration }}</small>
        </button>
      </div>
      <p v-if="!listMode" class="path-legend">
        箭头从先修节点指向后续节点。选择节点查看具体关系。
      </p>
      <ol class="path-nodes" :class="{ 'path-list-fallback': !listMode }">
        <li v-for="(lesson, index) in formalLessons" :key="lesson.id">
          <button
            type="button"
            class="path-node"
            :aria-pressed="selected === lesson.id"
            @click="selected = lesson.id"
          >
            <span
              class="node-number mono"
              :class="{ done: completed.includes(lesson.id) }"
            >
              <UiIcon
                v-if="completed.includes(lesson.id)"
                name="check"
              /><template v-else>{{
                String(index + 1).padStart(2, '0')
              }}</template>
            </span>
            <span
              ><strong>{{ lesson.title }}</strong
              ><small>{{ lesson.description }}</small></span
            >
            <UiIcon name="chevron" />
          </button>
        </li>
      </ol>
    </section>
    <section class="panel path-detail" aria-labelledby="node-title">
      <div class="feature-icon"><UiIcon name="layers" /></div>
      <div class="node-summary" aria-live="polite">
        <h2 id="node-title">{{ node.title }}</h2>
        <p>{{ node.description }}</p>
        <dl>
          <div>
            <dt>预计用时</dt>
            <dd>{{ node.duration }}</dd>
          </div>
          <div>
            <dt>学习状态</dt>
            <dd>
              {{ node.stage === 'preview' ? '预习 · ' : ''
              }}{{ completed.includes(node.id) ? '已完成' : '待学习' }}
            </dd>
          </div>
          <div>
            <dt>先修节点</dt>
            <dd v-if="prerequisites.length" class="node-relations">
              <button
                v-for="prerequisite in prerequisites"
                :key="prerequisite.id"
                type="button"
                class="text-link"
                @click="selected = prerequisite.id"
              >
                {{ prerequisite.title }}
              </button>
            </dd>
            <dd v-else>可直接开始</dd>
          </div>
          <div v-if="subsequent.length">
            <dt>后续节点</dt>
            <dd class="node-relations">
              <button
                v-for="next in subsequent"
                :key="next.id"
                type="button"
                class="text-link"
                @click="selected = next.id"
              >
                {{ next.title }}
              </button>
            </dd>
          </div>
        </dl>
      </div>
      <a class="button primary" :href="pageUrl(`classroom#${node.id}`)"
        >打开课程节点<UiIcon name="arrow"
      /></a>
    </section>
  </div>
  <section
    id="javascript-outline"
    class="panel path-board curriculum-outline"
    tabindex="-1"
    aria-labelledby="outline-title"
  >
    <h2 id="outline-title">JavaScript 八模块总纲</h2>
    <p>
      {{ formalLessons.length }} 节正课已开放，{{
        javascriptOutlineLessons.length - formalLessons.length
      }}
      节正课待开放。
    </p>
    <details v-for="module in outline" :key="module.title" :open="module.open">
      <summary>{{ module.title }}</summary>
      <ol>
        <li v-for="{ title, lesson } in module.entries" :key="title">
          <a
            v-if="lesson"
            class="text-link"
            :href="pageUrl(`classroom#${lesson.id}`)"
            >{{ title }}</a
          >
          <span v-else>{{ title }}</span>
          <small>{{
            lesson?.stage === 'preview'
              ? '预习已开放 · 正课待开放'
              : lesson
                ? '已开放'
                : '待开放'
          }}</small>
        </li>
      </ol>
    </details>
  </section>
</template>
