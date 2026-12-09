<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  validateCourse,
  type TeachingCourse,
} from '../../shared/teaching/schema'
import UiIcon from '../components/UiIcon.vue'
import { focusLocation } from '../preview/location-focus'
import LessonRenderer from './LessonRenderer.vue'

const props = withDefaults(
  defineProps<{
    content: unknown
    expected?: Pick<TeachingCourse['course'], 'id' | 'version'>
    completed?: string[]
    storageWarning?: boolean
    trackCompletion?: boolean
    previewLessonIds?: string[]
    outlineUrl?: string
    releasedVersions?: Record<string, number>
    lessonNumbers?: Record<string, number>
  }>(),
  { completed: () => [], previewLessonIds: () => [] },
)

const emit = defineEmits<{
  toggleComplete: [id: string]
  lessonChange: [id: string]
}>()

const parsed = computed(() => validateCourse(props.content, props.expected))
const lessons = computed(() =>
  parsed.value.ok
    ? parsed.value.data.modules.flatMap(({ introduction, title, lessons }) =>
        lessons.map((lesson) => ({
          lesson,
          mark: introduction.mark,
          moduleTitle: title,
        })),
      )
    : [],
)
const formal = computed(() =>
  lessons.value.filter(
    ({ lesson }) => !props.previewLessonIds.includes(lesson.id),
  ),
)
const count = computed(
  () =>
    formal.value.filter(({ lesson }) => props.completed.includes(lesson.id))
      .length,
)

function fragment() {
  return location.hash.slice(1)
}

const initialAnchor = fragment()
const activeAnchor = ref(initialAnchor)
const mobileTocOpen = ref(false)
const selected = computed(() => {
  const [id] = activeAnchor.value.split('--')
  return (
    lessons.value.find(({ lesson }) => lesson.id === id) ?? lessons.value[0]
  )
})
const index = computed(() => lessons.value.indexOf(selected.value))
const previous = computed(() => lessons.value[index.value - 1]?.lesson)
const next = computed(() => lessons.value[index.value + 1]?.lesson)
const releasedVersion = computed(
  () => selected.value && props.releasedVersions?.[selected.value.lesson.id],
)
const sections = computed(
  () =>
    selected.value?.lesson.blocks.flatMap((block) => {
      const title =
        block.type === 'analysis'
          ? block.disclosure.label
          : block.type === 'coding-challenge'
            ? block.challenge.title
            : 'title' in block && block.type !== 'knowledge' && block.title
      return title
        ? [{ anchor: selected.value.lesson.id + '--' + block.id, title }]
        : []
    }) ?? [],
)

watch(
  () => selected.value?.lesson.id,
  (id) => {
    mobileTocOpen.value = false
    if (id) emit('lessonChange', id)
  },
  { immediate: true },
)

async function followAnchor(initial = false) {
  const anchor = fragment()
  const [id] = anchor.split('--')
  if (id && !lessons.value.some(({ lesson }) => lesson.id === id)) return
  activeAnchor.value = anchor

  await nextTick()
  if (fragment() !== anchor) return
  const target =
    document.getElementById(anchor) ??
    document.getElementById(selected.value?.lesson.id ?? '')
  const heading = target?.querySelector<HTMLElement>('h1, h2, summary')
  target?.scrollIntoView?.()
  if (heading) {
    if (heading.matches('h1, h2')) heading.tabIndex = -1
    focusLocation(heading, initial)
  }
}

function onHashChange() {
  void followAnchor()
}

watch(releasedVersion, (version) => {
  if (version && fragment()) void followAnchor(true)
})

let initialFocusTimer = 0

function followInitialAnchor() {
  // Chrome can finish native fragment navigation after Vue mounts and clear focus.
  initialFocusTimer = window.setTimeout(() => {
    if (fragment() === initialAnchor) void followAnchor(true)
  })
}

onMounted(() => {
  window.addEventListener('hashchange', onHashChange)
  if (!initialAnchor) return
  if (document.readyState === 'complete') followInitialAnchor()
  else window.addEventListener('load', followInitialAnchor, { once: true })
})
onUnmounted(() => {
  window.removeEventListener('hashchange', onHashChange)
  window.removeEventListener('load', followInitialAnchor)
  window.clearTimeout(initialFocusTimer)
})
</script>

<template>
  <header v-if="!parsed.ok" class="page-intro">
    <h1 id="project-title">课程暂时无法显示</h1>
    <p role="alert">{{ parsed.message }}</p>
  </header>
  <LessonRenderer
    v-else-if="selected"
    :key="selected.lesson.id + ':' + (releasedVersion ?? 'bundled')"
    :released-version="releasedVersion"
    :course="parsed.data.course"
    :lesson="selected.lesson"
    :module-title="selected.moduleTitle"
    :mark="selected.mark"
    :lesson-number="lessonNumbers?.[selected.lesson.id] ?? index + 1"
    :preview="previewLessonIds.includes(selected.lesson.id)"
    :completed="completed.includes(selected.lesson.id)"
    :track-completion="trackCompletion"
    @toggle-complete="emit('toggleComplete', $event)"
  >
    <template #directory>
      <aside class="classroom-toc panel" aria-labelledby="toc-title">
        <h2 id="toc-title">
          <span :class="{ 'toc-desktop-label': sections.length }"
            >本课目录</span
          >
          <button
            v-if="sections.length"
            class="toc-mobile-toggle"
            type="button"
            aria-controls="lesson-sections"
            :aria-expanded="mobileTocOpen"
            @click="mobileTocOpen = !mobileTocOpen"
          >
            本课目录<UiIcon name="chevron" />
          </button>
        </h2>
        <nav
          v-if="sections.length"
          id="lesson-sections"
          class="lesson-sections"
          :class="{ expanded: mobileTocOpen }"
          aria-labelledby="toc-title"
        >
          <ol>
            <li v-for="{ anchor, title } in sections" :key="anchor">
              <a
                :href="'#' + anchor"
                :aria-current="activeAnchor === anchor ? 'location' : undefined"
              >
                {{ title }}
              </a>
            </li>
          </ol>
        </nav>
        <details class="lesson-switcher">
          <summary>切换课节</summary>
          <nav aria-label="所有可学课节">
            <ol>
              <li v-for="({ lesson }, lessonIndex) in lessons" :key="lesson.id">
                <a
                  :href="'#' + lesson.id"
                  :aria-current="
                    selected.lesson.id === lesson.id ? 'location' : undefined
                  "
                >
                  <span
                    class="mono"
                    :class="{ complete: completed.includes(lesson.id) }"
                  >
                    <UiIcon v-if="completed.includes(lesson.id)" name="check" />
                    <template v-else-if="previewLessonIds.includes(lesson.id)"
                      >–</template
                    >
                    <template v-else>{{
                      String(
                        lessonNumbers?.[lesson.id] ?? lessonIndex + 1,
                      ).padStart(2, '0')
                    }}</template>
                  </span>
                  {{ lesson.title }}
                  <small v-if="previewLessonIds.includes(lesson.id)"
                    >预习</small
                  >
                  <span v-if="completed.includes(lesson.id)" class="sr-only"
                    >，已完成</span
                  >
                </a>
              </li>
            </ol>
          </nav>
          <a v-if="outlineUrl" :href="outlineUrl" class="text-link"
            >查看课程总纲</a
          >
        </details>
        <template v-if="trackCompletion">
          <div class="toc-progress" role="status">
            <span>课程进度</span
            ><strong>{{ count }} / {{ formal.length }}</strong>
          </div>
          <progress :value="count" :max="formal.length" aria-label="本课进度" />
        </template>
        <p v-if="storageWarning" role="status" class="muted">
          浏览器无法保存进度。当前页面仍可记录完成状态。
        </p>
      </aside>
    </template>
    <template #navigation>
      <nav
        v-if="previous || next"
        class="lesson-pagination"
        aria-label="课堂翻页"
      >
        <a
          v-if="previous"
          :href="'#' + previous.id"
          class="button lesson-previous"
        >
          <small>上一课</small><strong>{{ previous.title }}</strong>
        </a>
        <a v-if="next" :href="'#' + next.id" class="button lesson-next">
          <small>下一课</small><strong>{{ next.title }}</strong>
        </a>
      </nav>
    </template>
  </LessonRenderer>
</template>
