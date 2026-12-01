<script setup lang="ts">
import { useLearningScope } from './learning-scope'
import { computed, ref } from 'vue'
import UiIcon from '../components/UiIcon.vue'
import { lessonEdges, lessons, type LessonId } from './lessons'

defineProps<{ completed: LessonId[] }>()
const selected = ref<LessonId>('references')
const listMode = ref(false)
const node = computed(
  () => lessons.find(({ id }) => id === selected.value) ?? lessons[0],
)
const prerequisites = computed(() =>
  lessons.filter(({ id }) =>
    lessonEdges.some(({ from, to }) => from === id && to === selected.value),
  ),
)
const subsequent = computed(() =>
  lessons.filter(({ id }) =>
    lessonEdges.some(({ from, to }) => from === selected.value && to === id),
  ),
)

// Coordinates match the button slots on the graph canvas.
const edgePaths: Record<string, string> = {
  'values-references': 'M 190 70 H 306',
  'references-copies': 'M 380 104 V 175',
  'references-check': 'M 357 104 C 340 158 160 122 143 175',
  'copies-check': 'M 310 210 H 194',
  'check-call-stack': 'M 120 244 V 315',
  'call-stack-scope': 'M 190 350 H 306',
}
const { pageUrl } = useLearningScope()
</script>

<template>
  <header class="page-intro">
    <p class="eyebrow"><UiIcon name="paths" /> JAVASCRIPT CURRICULUM</p>
    <h1 id="project-title">学习路线</h1>
    <p>从值与绑定出发，沿节点掌握对象引用、调用栈和词法作用域。</p>
  </header>
  <div class="path-grid">
    <section class="panel path-board" aria-labelledby="path-heading">
      <div class="section-bar">
        <span class="js-mark">JS</span>
        <div>
          <h2 id="path-heading">JavaScript · 基础机制</h2>
          <p>{{ completed.length }} / {{ lessons.length }} 个节点已完成</p>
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
      <div v-if="!listMode" class="path-graph" aria-label="知识路线图">
        <svg
          class="path-edges"
          viewBox="0 0 500 420"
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
            v-for="{ from, to } in lessonEdges"
            :key="`${from}-${to}`"
            :d="edgePaths[`${from}-${to}`]"
            :class="{ 'related-edge': from === selected || to === selected }"
            marker-end="url(#path-arrow)"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <button
          v-for="lesson in lessons"
          :key="lesson.id"
          type="button"
          class="graph-node"
          :class="`graph-${lesson.id}`"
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
        <li v-for="(lesson, index) in lessons" :key="lesson.id">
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
            <dd>{{ completed.includes(node.id) ? '已完成' : '待学习' }}</dd>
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
</template>
