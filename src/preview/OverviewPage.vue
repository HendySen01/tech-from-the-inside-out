<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef } from 'vue'
import UiIcon from '../components/UiIcon.vue'
import { coursesPayload, type CourseSummary } from '../../shared/courses'
import { javascript } from '../../shared/javascript'
import { useLearningScope } from './learning-scope'
import {
  lessons as bundledLessons,
  type LearningLesson,
  type LessonId,
} from './lessons'
import { javascriptOutline } from '../../shared/javascript-outline'
import { presets } from '../../shared/simulation'

const props = defineProps<{
  completed: LessonId[]
  courseLink: string
  resuming: boolean
  lessons: LearningLesson[]
}>()
const { pageUrl } = useLearningScope()
const moduleComplete = computed(() =>
  props.lessons
    .filter(({ stage }) => stage === 'formal')
    .every(({ id }) => props.completed.includes(id)),
)
const formalCount = computed(
  () => props.lessons.filter(({ stage }) => stage === 'formal').length,
)
const totalLessons = javascriptOutline.reduce(
  (count, module) => count + module.lessons.length,
  0,
)

const course = shallowRef<CourseSummary>()
const courseModule = computed(() =>
  course.value?.modules.find(({ slug }) => slug === javascript.module.slug),
)
const catalogLessons = computed(() => {
  return props.lessons.map((lesson) => {
    const entry = courseModule.value?.lessons.find(
      ({ slug, stage }) =>
        slug === lesson.id && (!stage || stage === lesson.stage),
    )
    return entry
      ? {
          ...lesson,
          title: entry.title,
          duration: `${entry.durationMinutes} 分钟`,
        }
      : lesson
  })
})

const catalogRequest = new AbortController()
onMounted(async () => {
  try {
    const response = await fetch('/api/courses', {
      signal: catalogRequest.signal,
    })
    if (!response.ok) return
    const data = coursesPayload.safeParse(await response.json())
    if (data.success && !catalogRequest.signal.aborted) {
      course.value = data.data.courses.find(({ slug, version, modules }) => {
        if (slug !== javascript.slug || version !== javascript.version)
          return false
        const entries = modules.find(
          ({ slug }) => slug === javascript.module.slug,
        )?.lessons
        return (
          !!entries &&
          bundledLessons
            .filter(({ stage }) => stage === 'formal')
            .every(({ id }) =>
              modules.some((module) =>
                module.lessons.some(({ slug }) => slug === id),
              ),
            )
        )
      })
    }
  } catch {
    // Local course content remains usable while the catalogue is unavailable.
  }
})
onUnmounted(() => catalogRequest.abort())

const upcoming = [
  { name: 'TypeScript', mark: 'TS', anchor: 'typescript' },
  { name: 'Python', mark: 'PY', anchor: 'python' },
  { name: 'Prompt Engineering', mark: 'PE', anchor: 'prompt-engineering' },
  { name: 'RAG', mark: 'RAG', anchor: 'rag' },
  { name: 'AI Agent', mark: 'AI', anchor: 'ai-agent' },
]
</script>

<template>
  <section class="hero glass">
    <div class="hero-content">
      <p class="eyebrow">
        <span class="status-dot" /> DEVELOPER LEARNING WORKSPACE
      </p>
      <h1 id="project-title" lang="en">
        Tech from the<br /><em>Inside Out.</em>
      </h1>
      <p class="hero-description">
        从原理出发，用代码验证。沿着 JavaScript
        路线，把看不见的运行机制变成可以观察和操作的实验。
      </p>
      <div class="actions">
        <a :href="courseLink" class="button primary"
          >{{ completed.length || resuming ? '继续学习' : '开始学习'
          }}<UiIcon name="arrow"
        /></a>
        <a :href="pageUrl('paths')" class="button"
          ><UiIcon name="paths" />浏览路线</a
        >
      </div>
    </div>
    <div class="hero-art" aria-hidden="true">
      <div class="orbit orbit-outer"></div>
      <div class="orbit orbit-middle"></div>
      <div class="orbit orbit-inner"></div>
      <div class="art-axis art-axis-x"></div>
      <div class="art-axis art-axis-y"></div>
      <div class="art-layer art-layer-bottom"></div>
      <div class="art-layer art-layer-middle"></div>
      <div class="art-layer art-layer-top"><span>{ }</span></div>
      <div class="art-chip art-chip-a">a</div>
      <div class="art-chip art-chip-b">b</div>
      <div class="art-chip art-chip-code">&lt;/&gt;</div>
      <div class="art-caption">JS / VALUE → REFERENCE</div>
    </div>
  </section>

  <section class="overview-section" aria-labelledby="learning-title">
    <div class="section-heading">
      <div>
        <h2 id="learning-title">课程目录</h2>
        <p>从 JavaScript 的值与对象开始。</p>
      </div>
    </div>
    <ul class="catalog-grid" aria-label="课程入口">
      <li>
        <a :href="courseLink" class="panel catalog-entry available">
          <span class="js-mark" aria-hidden="true">JS</span>
          <span
            ><strong>{{ course?.title ?? javascript.title }}</strong
            ><small>{{
              moduleComplete ? '当前正课已完成' : '进入课程'
            }}</small></span
          >
          <UiIcon name="arrow" />
        </a>
      </li>
      <li v-for="course in upcoming" :id="course.anchor" :key="course.anchor">
        <div class="panel catalog-entry">
          <span class="catalog-mark mono" aria-hidden="true">{{
            course.mark
          }}</span>
          <span
            ><strong>{{ course.name }}</strong
            ><small>尚未开放</small></span
          >
        </div>
      </li>
    </ul>
    <div class="overview-grid">
      <article
        class="panel overview-course"
        :data-catalog-source="courseModule ? 'api' : 'local'"
      >
        <div class="course-card-top">
          <span class="js-mark">JS</span>
          <div>
            <h3>
              {{ course?.title ?? javascript.title }} ·
              {{
                formalCount > 8
                  ? '课节目录'
                  : (courseModule?.title ?? javascript.module.title)
              }}
            </h3>
            <p>
              {{ formalCount }} 节正式课 / {{ totalLessons }} 节规划 ·
              {{ Object.keys(presets).length }} 个实验室预设
            </p>
          </div>
          <a
            :href="pageUrl('paths')"
            class="icon-link"
            aria-label="查看 JavaScript 学习路线"
            ><UiIcon name="diagonal"
          /></a>
        </div>
        <ul class="overview-lessons">
          <li v-for="lesson in catalogLessons" :key="lesson.id">
            <a :href="pageUrl(`classroom#${lesson.id}`)">
              <span
                class="lesson-dot"
                :class="{ done: completed.includes(lesson.id) }"
              >
                <UiIcon v-if="completed.includes(lesson.id)" name="check" />
              </span>
              {{ lesson.title }}{{ lesson.stage === 'preview' ? '（预习）' : ''
              }}<span class="row-tail">{{
                completed.includes(lesson.id) ? '已完成' : lesson.duration
              }}</span>
            </a>
          </li>
        </ul>
        <a :href="pageUrl('paths#javascript-outline')" class="text-link"
          >查看八模块总纲与待开放课节</a
        >
      </article>
      <article class="panel overview-lab">
        <div class="course-card-top">
          <span class="feature-icon"><UiIcon name="playground" /></span>
          <div>
            <h3>代码实验室</h3>
            <p>读代码，逐步观察变量变化</p>
          </div>
        </div>
        <pre
          class="mini-code"
        ><code><span class="syntax-key">const</span> a = { count: <span class="syntax-number">1</span> }
<span class="syntax-key">const</span> b = a
b.count = <span class="syntax-number">2</span></code></pre>
        <a :href="pageUrl('playground')" class="text-link"
          >打开实验室 <UiIcon name="arrow"
        /></a>
      </article>
    </div>
  </section>
</template>
