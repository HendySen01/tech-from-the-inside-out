<script setup lang="ts">
import { computed, ref } from 'vue'
import UiIcon from '../components/UiIcon.vue'
import { lessons, type LessonId } from './lessons'

defineProps<{ completed: LessonId[] }>()
const selected = ref<LessonId>('references')
const node = computed(
  () => lessons.find(({ id }) => id === selected.value) ?? lessons[0],
)
const prerequisite = computed(() => lessons[lessons.indexOf(node.value) - 1])
const subsequent = computed(() => lessons[lessons.indexOf(node.value) + 1])
</script>

<template>
  <header class="page-intro">
    <p class="eyebrow"><UiIcon name="paths" /> JAVASCRIPT CURRICULUM</p>
    <h1 id="project-title">学习路线</h1>
    <p>从值与变量绑定出发，沿节点掌握对象引用与浅拷贝。</p>
  </header>
  <div class="path-grid">
    <section class="panel path-board" aria-labelledby="path-heading">
      <div class="section-bar">
        <span class="js-mark">JS</span>
        <div>
          <h2 id="path-heading">JavaScript · 值与对象</h2>
          <p>{{ completed.length }} / {{ lessons.length }} 个节点已完成</p>
        </div>
      </div>
      <ol class="path-nodes">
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
          <div v-if="prerequisite">
            <dt>先修节点</dt>
            <dd>
              <button
                type="button"
                class="text-link"
                @click="selected = prerequisite.id"
              >
                {{ prerequisite.title }}
              </button>
            </dd>
          </div>
          <div v-if="subsequent">
            <dt>后续节点</dt>
            <dd>
              <button
                type="button"
                class="text-link"
                @click="selected = subsequent.id"
              >
                {{ subsequent.title }}
              </button>
            </dd>
          </div>
        </dl>
      </div>
      <a class="button primary" :href="`/preview/classroom#${node.id}`"
        >打开课程节点<UiIcon name="arrow"
      /></a>
    </section>
  </div>
</template>
