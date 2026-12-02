<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { GenerationLesson } from '../../server/course-generation/catalog'
import type { Unit } from '../../server/course-generation/modular-protocol'
import type { Draft } from '../../server/course-generation/protocol'
import type { Settings } from '../../server/course-generation/studio-actions'
import type { ResponseKind } from '../../server/course-generation/persistence'
import type { studioAction } from '../../server/course-generation/studio-actions'
import type {
  Job,
  studioRuns,
} from '../../server/course-generation/studio-history'
import type { z } from 'zod'
import { provideDraftLearningScope } from '../preview/learning-scope'
import { javascriptContent } from '../teaching/content/javascript'
import LessonRenderer from '../teaching/LessonRenderer.vue'
import type { LifecycleAction } from '../../server/course-generation/publication'
import type { Phase } from '../../server/course-generation/studio-store'
import './studio.css'

type Lesson = Pick<
  GenerationLesson,
  'id' | 'number' | 'title' | 'module' | 'status'
>
type Run = ReturnType<typeof studioRuns>[number]
type Action =
  z.infer<typeof studioAction> | { kind: LifecycleAction; revision: number }
type State = {
  draft?: Draft
  phase?: Phase
  revisions: number[]
  versions: { revision: number; phase: Phase }[]
  jobs: Job[]
  runs: Run[]
  trialRunId?: string
  trialCalls: number
  nextTrialUnit?: Unit
  active: boolean
}
type Tab = 'preview' | 'editor' | 'compare' | 'jobs'
const tabs: { id: Tab; label: string }[] = [
  { id: 'preview', label: '课件预览' },
  { id: 'editor', label: '内容编辑' },
  { id: 'compare', label: '版本比较' },
  { id: 'jobs', label: '生成记录' },
]
const units: { id: Unit | 'assembly'; label: string }[] = [
  { id: 'plan', label: '教学规划' },
  { id: 'body', label: '正文与代码' },
  { id: 'lab', label: '图解与交互实验' },
  { id: 'assessment', label: '题目与独立实践' },
  { id: 'assembly', label: '组装与校验' },
]
const stageNames: Record<string, string> = {
  understand: '理解',
  predict: '预测',
  experiment: '实验',
  explain: '解释',
  build: '实践',
  review: '回顾',
}
const course = { id: 'javascript-draft', title: 'JavaScript', version: 1 }
defineProps<{ learningUrl: string }>()
const emit = defineEmits<{ sessionChanged: [] }>()
const phaseNames: Record<Phase, string> = {
  draft: '草稿',
  pending_review: '待审核',
  reviewed: '已审核',
  published: '已发布',
  archived: '已归档',
}
const phase = ref<Phase>()
const testLesson = ref('')
const pending = new AbortController()
provideDraftLearningScope(undefined, (query) =>
  route('feedback', '&' + query + '&revision=' + draft.value?.revision),
)
const lessons = ref<Lesson[]>([])
const allowPaid = ref(false)
const sessionError = ref('')
const lessonId = ref('lesson-09')
const draft = ref<Draft>()
const revisions = ref<number[]>([])
const versionPhases = ref<Record<number, Phase>>({})
const jobs = ref<Job[]>([])
const trialRunId = ref<string>()
const trialCalls = ref(0)
const nextTrialUnitId = ref<Unit>()
const nextTrialUnit = computed(() =>
  units.find(({ id }) => id === nextTrialUnitId.value),
)
const runs = ref<Run[]>([])
const running = ref(false)
const busy = ref(false)
const notice = ref('')
const error = ref('')
const tab = ref<Tab>('preview')
const revision = ref<number>()
const compareRevision = ref<number>()
const compareDraft = ref<Draft>()
const runId = ref('')
const blockId = ref('')
const editor = ref('')
const raw = ref<{ text: string; parseError?: string }>()
const settings = ref<Settings>({
  provider: 'mock',
  model: 'deepseek-flash',
  thinking: 'none',
  output: 'responses-json-schema',
  maxTokens: 6000,
  timeout: 120000,
  retries: 0,
})
const compact = ref(false)
const simulateFailure = ref(false)
const hash = ref(location.hash.slice(1))
const lesson = computed(() =>
  lessons.value.find((item) => item.id === lessonId.value),
)
const modules = computed(() =>
  lessons.value.reduce(
    (groups, item) =>
      groups.set(item.module, [...(groups.get(item.module) ?? []), item]),
    new Map<string, Lesson[]>(),
  ),
)
const formalLessons = computed(() =>
  lessons.value.filter(({ id }) => id !== testLesson.value),
)
const formalModuleCount = computed(
  () => new Set(formalLessons.value.map(({ module }) => module)).size,
)
const isDeepSeek = computed(() => settings.value.provider === 'deepseek')
watch(isDeepSeek, (value) => {
  if (!value) return
  Object.assign(settings.value, {
    model: 'deepseek-v4-pro',
    thinking: 'high',
    output: 'responses-json-schema',
    maxTokens: 10000,
    retries: 0,
  })
})
const run = computed(() =>
  isDeepSeek.value
    ? runs.value.find((item) => item.id === trialRunId.value)
    : (runs.value.find((item) => item.id === runId.value) ??
      runs.value.find(
        (item) =>
          item.id !== trialRunId.value &&
          item.baseRevision === (revisions.value[0] ?? 0),
      ) ??
      runs.value.find((item) => item.id !== trialRunId.value)),
)
const blockIndex = computed(
  () =>
    draft.value?.lesson.blocks.findIndex(({ id }) => id === blockId.value) ??
    -1,
)
const selectedBlock = computed(
  () => draft.value?.lesson.blocks[blockIndex.value],
)
const atLatest = computed(() => draft.value?.revision === revisions.value[0])
const protectedDraft = computed(
  () =>
    (phase.value !== undefined && phase.value !== 'draft') ||
    draft.value?.review === 'approved' ||
    Boolean(draft.value?.approvedBlocks?.length),
)
const protectedBlock = computed(
  () =>
    (phase.value !== undefined && phase.value !== 'draft') ||
    draft.value?.review === 'approved' ||
    draft.value?.approvedBlocks?.includes(blockId.value),
)
const generationReason = computed(() => {
  if (busy.value || running.value) return '工作台正在处理任务，请等待任务结束。'
  if (!atLatest.value || revision.value)
    return '当前在查看历史版本，请切换到最新版。'
  if (
    !Number.isInteger(settings.value.maxTokens) ||
    settings.value.maxTokens < 2000 ||
    settings.value.maxTokens > 10000 ||
    !Number.isInteger(settings.value.timeout) ||
    settings.value.timeout < 1000 ||
    settings.value.timeout > 120000 ||
    !Number.isInteger(settings.value.retries) ||
    settings.value.retries < 0 ||
    settings.value.retries > 2
  )
    return '请填写有效的输出 Token（2000–10000）、超时（1000–120000 ms）和重试次数（0–2）。'
  if (!isDeepSeek.value)
    return ['lesson-09', 'scope', testLesson.value].includes(lessonId.value)
      ? ''
      : '此课节没有 Mock 夹具，请选择下方列出的测试课节。'
  if (lessonId.value !== 'lesson-09')
    return '本次真实验收仅开放第 09 课，请切换课节。'
  if (!allowPaid.value)
    return '请通过启用真实验收的本机开发工作台使用 DeepSeek。'
  if (!nextTrialUnit.value)
    return run.value?.assembledRevision
      ? '生成已完成，请查看检查点和课件预览。'
      : trialCalls.value >= 4
        ? '已用完本轮 4 次请求，请查看检查点与诊断。'
        : '当前没有可续跑的真实阶段，请查看规划与检查点。'
  return ''
})
const draftLockReason = computed(() =>
  !protectedDraft.value
    ? ''
    : phase.value === 'pending_review'
      ? '当前版本待审核。需要修改时，请退回草稿。'
      : phase.value && phase.value !== 'draft'
        ? '当前版本已锁定。需要修改时，请创建可编辑草稿。'
        : '草稿含已审核的内容块，可编辑其余内容块。',
)
const modularReason = computed(
  () =>
    generationReason.value ||
    draftLockReason.value ||
    (!isDeepSeek.value && lessonId.value === 'scope'
      ? '第 11 课仅有整课夹具，请使用整课生成。'
      : '') ||
    (isDeepSeek.value &&
    run.value &&
    run.value.baseRevision !== (revisions.value[0] ?? 0)
      ? '检查点对应的草稿版本已变化，请核对生成记录。'
      : ''),
)
const wholeReason = computed(() =>
  isDeepSeek.value
    ? '真实验收按阶段消耗请求，请使用模块化生成。'
    : generationReason.value || draftLockReason.value,
)
const regenerateReason = computed(() =>
  isDeepSeek.value
    ? '真实验收只调用独立模块。请用「保存修订」局部校订。'
    : generationReason.value ||
      (protectedBlock.value
        ? '内容块已锁定，请选择可编辑的内容块或版本。'
        : ''),
)
const canModular = computed(() => !modularReason.value)
const canResume = computed(
  () =>
    canModular.value &&
    run.value &&
    run.value.id !== trialRunId.value &&
    run.value.baseRevision === (revisions.value[0] ?? 0),
)
const reference = computed(() => {
  const id = hash.value.split('--')[0]
  if (!id || id === draft.value?.lesson.id || tab.value !== 'preview') return
  return javascriptContent.modules
    .flatMap(({ lessons }) => lessons)
    .find((item) => item.id === id)
})
const preview = computed(() =>
  reference.value
    ? { ...reference.value, actions: undefined }
    : draft.value?.lesson,
)
const totals = computed(() => {
  const attempts = jobs.value.flatMap((job) => job.attempts)
  return {
    calls: jobs.value.reduce((sum, { calls }) => sum + calls, 0),
    input: attempts.reduce((sum, { usage }) => sum + (usage?.input ?? 0), 0),
    output: attempts.reduce((sum, { usage }) => sum + (usage?.output ?? 0), 0),
    cached: attempts.reduce(
      (sum, { usage }) => sum + (usage?.cachedInput ?? 0),
      0,
    ),
    elapsed: attempts.reduce((sum, { elapsedMs }) => sum + (elapsedMs ?? 0), 0),
    cost: jobs.value.reduce(
      (sum, { estimatedUsd }) => sum + (estimatedUsd ?? 0),
      0,
    ),
    incomplete: jobs.value.some(({ estimatedUsd }) => estimatedUsd === null),
  }
})
function blockTitle(block: NonNullable<Draft['lesson']['blocks'][number]>) {
  return 'title' in block && block.title ? block.title : block.type
}
function diffRows(previous: Draft, current: Draft) {
  const details = (draft: Draft) => ({
    objectives: draft.lesson.objectives,
    priorKnowledge: draft.lesson.priorKnowledge,
    durationMinutes: draft.lesson.durationMinutes,
    capabilityGaps: draft.capabilityGaps,
    review: draft.review,
    approvedBlocks: draft.approvedBlocks,
  })
  const byId = (draft: Draft) =>
    new Map(
      draft.lesson.blocks.map((block, index) => [
        block.id,
        {
          block,
          stage: draft.stages[index],
          correctOption:
            'questionId' in block ? draft.grading[block.questionId] : undefined,
          objectiveIndices: draft.objectiveCoverage?.[block.id],
        },
      ]),
    )
  const before = byId(previous),
    after = byId(current)
  const changed = [...new Set([...before.keys(), ...after.keys()])].flatMap(
    (id) => {
      const left = before.get(id),
        right = after.get(id)
      if (JSON.stringify(left) === JSON.stringify(right)) return []
      const content = right ?? left
      return content
        ? [
            {
              id,
              label: blockTitle(content.block),
              status: left ? (right ? '修改' : '移除') : '新增',
              left,
              right,
            },
          ]
        : []
    },
  )
  const left = details(previous),
    right = details(current)
  return [
    ...(JSON.stringify(left) === JSON.stringify(right)
      ? []
      : [{ id: 'lesson', label: '课节与审核', status: '修改', left, right }]),
    ...changed,
  ]
}
const diff = computed(() =>
  compareDraft.value && draft.value
    ? diffRows(compareDraft.value, draft.value)
    : [],
)

async function api<T>(route: string, options?: RequestInit): Promise<T> {
  const response = await fetch(route, { ...options, signal: pending.signal })
  if (response.status === 401 || response.status === 403) emit('sessionChanged')
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}
const route = (view: string, params = '') =>
  '/api/studio?view=' +
  view +
  '&lesson=' +
  encodeURIComponent(lessonId.value) +
  params
async function refresh() {
  const target = lessonId.value
  const selected = revision.value
  const state = await api<State>(
    route('state', selected ? '&revision=' + selected : ''),
  )
  if (target !== lessonId.value || selected !== revision.value) return
  if (
    state.draft?.revision !== draft.value?.revision ||
    state.draft?.lesson.id !== draft.value?.lesson.id
  )
    draft.value = state.draft
  phase.value = state.phase
  if (selected) return
  revisions.value = state.revisions
  versionPhases.value = Object.fromEntries(
    state.versions.map(({ revision, phase }) => [revision, phase]),
  )
  jobs.value = state.jobs
  trialRunId.value = state.trialRunId
  trialCalls.value = state.trialCalls
  nextTrialUnitId.value = state.nextTrialUnit
  runs.value = state.runs
  running.value = state.active
}
let timer: ReturnType<typeof setInterval> | undefined
function onHash() {
  hash.value = location.hash.slice(1)
  void nextTick(() => document.getElementById(hash.value)?.scrollIntoView())
}
onMounted(async () => {
  try {
    const catalog = await api<{
      lessons: Lesson[]
      allowPaid: boolean
      testLesson: string
    }>(route('catalog'))
    testLesson.value = catalog.testLesson
    document.title = 'Course Studio · Tech from the Inside Out'
    lessons.value = catalog.lessons
    allowPaid.value = catalog.allowPaid
    await refresh()
    if (trialRunId.value) settings.value.provider = 'deepseek'
    if (pending.signal.aborted) return
    timer = setInterval(() => {
      if (!busy.value && !running.value) return
      void refresh().catch(() => {})
    }, 650)
  } catch (cause) {
    sessionError.value = (cause as Error).message
  }
  if (!pending.signal.aborted) window.addEventListener('hashchange', onHash)
})
onBeforeUnmount(() => {
  pending.abort()
  clearInterval(timer)
  window.removeEventListener('hashchange', onHash)
})
async function safeRefresh() {
  try {
    await refresh()
    if (pending.signal.aborted) return
  } catch (cause) {
    error.value = (cause as Error).message
  }
}
function chooseRevision(event: Event) {
  revision.value =
    Number((event.target as HTMLSelectElement).value) || undefined
  void safeRefresh()
}
function chooseLesson(id: string) {
  lessonId.value = id
  revision.value = undefined
  compareRevision.value = undefined
  compareDraft.value = undefined
  draft.value = undefined
  phase.value = undefined
  revisions.value = []
  versionPhases.value = {}
  jobs.value = []
  trialRunId.value = undefined
  trialCalls.value = 0
  nextTrialUnitId.value = undefined
  runs.value = []
  runId.value = ''
  raw.value = undefined
  error.value = ''
  notice.value = ''
  if (location.hash) history.replaceState(null, '', '/studio')
  hash.value = ''
  void safeRefresh()
}
watch(draft, (value) => {
  if (!value?.lesson.blocks.some(({ id }) => id === blockId.value))
    blockId.value = value?.lesson.blocks[0]?.id ?? ''
})
watch([draft, blockId], () => {
  const current = draft.value,
    block = selectedBlock.value
  if (!current || !block) {
    editor.value = ''
    return
  }
  editor.value = JSON.stringify(
    {
      schemaVersion: current.schemaVersion,
      capabilityGaps: [],
      item: {
        stage: current.stages[blockIndex.value],
        block,
        ...('questionId' in block && {
          correctOption: current.grading[block.questionId],
        }),
        ...((block.type === 'practice' || 'questionId' in block) && {
          objectiveIndices: current.objectiveCoverage?.[block.id] ?? [0],
        }),
      },
    },
    null,
    2,
  )
})
watch(compareRevision, async (value) => {
  compareDraft.value = undefined
  if (!value) return
  const target = lessonId.value
  try {
    const state = await api<State>(route('state', '&revision=' + value))
    if (target === lessonId.value && compareRevision.value === value)
      compareDraft.value = state.draft
  } catch (cause) {
    error.value = (cause as Error).message
  }
})
async function execute(action: Action, label: string) {
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    await api(route('action'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(action),
    })
    revision.value = undefined
    if (action.kind === 'modular' && !action.runId) runId.value = ''
    await refresh()
    if (pending.signal.aborted) return
    notice.value = label
  } catch (cause) {
    error.value = (cause as Error).message
  } finally {
    if (error.value) await safeRefresh()
    busy.value = false
  }
}
function modular(id?: string, only?: Unit) {
  const fault = !isDeepSeek.value && !id && simulateFailure.value
  simulateFailure.value = false
  if (!id) runId.value = ''
  void execute(
    {
      kind: 'modular',
      settings: settings.value,
      runId: id,
      only,
      compact: !isDeepSeek.value && compact.value,
      simulateFailure: fault,
    },
    only ? '模块结果已保存' : '模块化任务已完成',
  )
}
function generateNextStage() {
  if (!isDeepSeek.value) return modular()
  const unit = nextTrialUnit.value?.id
  if (unit && unit !== 'assembly') modular(trialRunId.value, unit)
}
function stageStatus(id: Unit | 'assembly') {
  const current = run.value
  if (!current) return '待运行'
  if (id === 'assembly')
    return current.assembledRevision
      ? '已校验'
      : current.assemblyError
        ? '失败'
        : '待运行'
  if (id !== 'plan' && current.unitCorrections?.[id]) return '已校订'
  const job = jobs.value.find(
    (item) =>
      item.runId === current.id &&
      (item.unit === id ||
        (item.unit === 'body-and-lab' && (id === 'lab' || id === 'body'))),
  )
  if (job?.status === 'failed')
    return current.completed.includes(id) ? '重试失败，已保留旧结果' : '失败'
  if (job?.status === 'running') return running.value ? '运行中' : '已中断'
  if (job?.status === 'cancelled') return '已取消'
  return current.completed.includes(id) ? '已保存' : '待运行'
}
const jobStatus: Record<string, string> = {
  succeeded: '已通过',
  failed: '失败',
  cancelled: '已取消',
  running: '运行中',
}
function date(value: string) {
  return new Date(value).toLocaleString('zh-CN', {
    timeZone: 'Asia/Macau',
    hour12: false,
  })
}
async function showRaw(job: Job, attempt: number, kind: ResponseKind = 'raw') {
  raw.value = undefined
  try {
    const result = await api<{ raw: string; parseError?: string }>(
      route(
        'raw',
        '&job=' +
          job.jobId +
          '&attempt=' +
          attempt +
          (kind === 'error'
            ? '&rejection=1'
            : kind === 'envelope'
              ? '&envelope=1'
              : ''),
      ),
    )
    raw.value = { text: result.raw, parseError: result.parseError }
    await nextTick()
    document
      .getElementById('raw-response')
      ?.scrollIntoView({ block: 'nearest' })
  } catch (cause) {
    error.value = (cause as Error).message
  }
}
</script>

<template>
  <div class="studio-shell">
    <header class="studio-header">
      <div class="studio-brand">
        <span aria-hidden="true" class="studio-mark"
          ><i></i><i></i><i></i
        ></span>
        <div>Course Studio<small>Tech from the Inside Out</small></div>
      </div>
      <span v-if="lessons.length" class="studio-environment"
        ><i></i>
        {{ allowPaid ? '本机 · Neon development' : '本机 · 离线 Mock' }}</span
      >
    </header>
    <main v-if="!lessons.length" class="studio-locked">
      <h1>作者访问</h1>
      <p>{{ sessionError || '正在读取工作台…' }}</p>
      <a v-if="sessionError" class="button" :href="learningUrl"
        >返回学习工作区</a
      >
    </main>
    <div v-else class="studio-layout">
      <aside class="studio-outline" aria-label="课程总纲">
        <nav class="studio-switch" aria-label="切换工作区">
          <a class="button" :href="learningUrl">学习工作区</a>
        </nav>
        <div class="studio-aside-heading">
          <p>课程总纲</p>
          <strong>JavaScript</strong
          ><small
            >{{ formalModuleCount }} 个模块 ·
            {{ formalLessons.length }} 节正课</small
          >
          <small v-if="testLesson">Studio 测试课程 · 1 节</small>
        </div>
        <label class="studio-mobile-lessons"
          >选择课节
          <select
            :value="lessonId"
            :disabled="busy"
            @change="chooseLesson(($event.target as HTMLSelectElement).value)"
          >
            <optgroup
              v-for="[module, entries] in modules"
              :key="module"
              :label="module"
            >
              <option
                v-for="entry in entries"
                :key="entry.id"
                :value="entry.id"
              >
                {{ entry.id === testLesson ? '' : entry.number }}
                {{ entry.title }}
              </option>
            </optgroup>
          </select>
        </label>
        <nav aria-label="移动工作台导航" class="studio-mobile-nav">
          <a href="#studio-generation">生成与审核</a>
          <a href="#studio-main">课件与记录</a>
        </nav>
        <div class="studio-outline-list">
          <details
            v-for="[module, entries] in modules"
            :key="module"
            :open="entries.some((item) => item.id === lessonId)"
          >
            <summary>{{ module }}</summary>
            <button
              v-for="entry in entries"
              :key="entry.id"
              type="button"
              :disabled="busy"
              :aria-current="entry.id === lessonId ? 'page' : undefined"
              @click="chooseLesson(entry.id)"
            >
              <span v-if="entry.id !== testLesson">{{ entry.number }}</span>{{
                entry.title
              }}
            </button>
          </details>
        </div>
      </aside>

      <main id="studio-main" class="studio-main">
        <section class="studio-hero">
          <p class="studio-kicker">
            {{ lesson?.module }}
            <template v-if="lessonId !== testLesson"
              ><span>/</span> 第 {{ lesson?.number }} 课</template
            >
          </p>
          <h1 id="studio-lesson-title" tabindex="-1">{{ lesson?.title }}</h1>
          <div class="studio-version">
            <label
              >草稿版本
              <select
                :value="revision ?? ''"
                :disabled="busy"
                @change="chooseRevision"
              >
                <option value="">
                  最新版{{ revisions[0] ? ' · v' + revisions[0] : '' }}
                </option>
                <option
                  v-for="version in revisions"
                  :key="version"
                  :value="version"
                >
                  v{{ version }} · {{ phaseNames[versionPhases[version]] }}
                </option>
              </select>
            </label>
            <span v-if="draft" class="studio-chip">
              {{
                draft.origin === 'edited'
                  ? '离线校订 · '
                  : draft.origin === 'author-edit'
                    ? '作者修订 · '
                    : ''
              }}{{ phase ? phaseNames[phase] : '草稿' }}
            </span>
          </div>
        </section>
        <div
          v-if="error || notice"
          class="studio-message"
          :class="{ 'studio-error': error }"
          :role="error ? 'alert' : 'status'"
        >
          {{ error || notice }}
        </div>
        <nav aria-label="作者工作区" class="studio-tabs">
          <button
            v-for="item in tabs"
            :key="item.id"
            type="button"
            :aria-current="tab === item.id ? 'page' : undefined"
            @click="tab = item.id"
          >
            {{ item.label }}
          </button>
        </nav>

        <section v-if="tab === 'preview'" class="studio-work">
          <div v-if="preview && draft" class="studio-renderer">
            <a v-if="reference" :href="'#' + draft.lesson.id">返回草稿</a>
            <LessonRenderer
              :key="preview.id + '-' + draft.revision"
              :lesson="preview"
              :course="course"
              :module-title="reference ? '参考课节' : (lesson?.module ?? '')"
              :lesson-number="Number(lesson?.number)"
              :preview="Boolean(reference)"
              :completed="false"
              :track-completion="false"
              :labelled-by="reference ? undefined : 'studio-lesson-title'"
            />
          </div>
          <p v-else class="studio-empty">
            此课节暂无草稿。使用生成面板创建第一个版本。
          </p>
        </section>

        <section v-else-if="tab === 'editor'" class="studio-work">
          <template v-if="draft && selectedBlock">
            <div class="studio-section-head">
              <h2>内容块</h2>
              <span>{{ draft.lesson.blocks.length }} 个块</span>
            </div>
            <label
              >定位内容块
              <select v-model="blockId">
                <option
                  v-for="(block, index) in draft.lesson.blocks"
                  :key="block.id"
                  :value="block.id"
                >
                  {{ stageNames[draft.stages[index]] }} ·
                  {{ blockTitle(block) }}
                </option>
              </select>
            </label>
            <label class="studio-code-label"
              >结构化内容（JSON）
              <textarea
                v-model="editor"
                :readonly="!atLatest || protectedBlock"
                rows="17"
                spellcheck="false"
              ></textarea>
            </label>
            <div class="studio-buttons">
              <button
                type="button"
                class="studio-primary"
                :disabled="busy || running || !atLatest || protectedBlock"
                @click="
                  execute(
                    {
                      kind: 'edit',
                      revision: draft.revision,
                      blockId,
                      text: editor,
                    },
                    '已保存修订，课件预览已更新',
                  )
                "
              >
                保存修订
              </button>
              <button
                type="button"
                :disabled="Boolean(regenerateReason)"
                :aria-describedby="
                  regenerateReason ? 'studio-regenerate-reason' : undefined
                "
                @click="
                  execute(
                    {
                      kind: 'regenerate',
                      revision: draft.revision,
                      blockId,
                      settings,
                    },
                    '已生成替换块',
                  )
                "
              >
                仅重新生成此块
              </button>
              <p
                v-if="regenerateReason"
                id="studio-regenerate-reason"
                class="studio-hint"
              >
                {{ regenerateReason }}
              </p>
              <button
                type="button"
                :disabled="busy || running || !atLatest || protectedBlock"
                @click="
                  execute(
                    { kind: 'review', revision: draft.revision, blockId },
                    '此块已通过审核并锁定',
                  )
                "
              >
                审核通过此块
              </button>
            </div>
            <p v-if="protectedBlock" class="studio-hint">此块当前已锁定。</p>
          </template>
          <p v-else class="studio-empty">生成草稿后即可编辑内容块。</p>
        </section>

        <section v-else-if="tab === 'compare'" class="studio-work">
          <div class="studio-section-head">
            <h2>比较草稿</h2>
            <span v-if="draft">当前 v{{ draft.revision }}</span>
          </div>
          <label
            >基准版本
            <select v-model="compareRevision">
              <option :value="undefined">选择版本</option>
              <option
                v-for="version in revisions.filter(
                  (item) => item !== draft?.revision,
                )"
                :key="version"
                :value="version"
              >
                v{{ version }}
              </option>
            </select>
          </label>
          <template v-if="compareDraft">
            <p class="studio-hint">
              v{{ compareDraft.revision }} → v{{ draft?.revision }} ·
              {{ diff.length }} 项变更
            </p>
            <details
              v-for="item in diff"
              :key="item.id"
              class="studio-comparison"
            >
              <summary>{{ item.status }} · {{ item.label }}</summary>
              <div class="studio-diff">
                <pre>{{ JSON.stringify(item.left ?? null, null, 2) }}</pre>
                <pre>{{ JSON.stringify(item.right ?? null, null, 2) }}</pre>
              </div>
            </details>
          </template>
        </section>

        <section v-else class="studio-work">
          <div class="studio-section-head">
            <h2>生成与诊断</h2>
            <span>{{ jobs.length }} 项任务</span>
          </div>
          <div v-if="raw" id="raw-response" class="studio-raw">
            <div class="studio-section-head">
              <h3>归档原文</h3>
              <button type="button" @click="raw = undefined">关闭</button>
            </div>
            <p v-if="raw.parseError" class="studio-error">
              {{ raw.parseError }}
            </p>
            <pre>{{ raw.text }}</pre>
          </div>
          <p v-if="!jobs.length" class="studio-empty">此课节暂无生成记录。</p>
          <details v-for="job in jobs" :key="job.jobId" class="studio-job">
            <summary>
              <span
                ><strong>{{ job.model }}</strong
                ><small
                  >{{ date(job.createdAt) }} ·
                  {{
                    job.unit === 'body-and-lab'
                      ? '正文与实验'
                      : (units.find((unit) => unit.id === job.unit)?.label ??
                        (job.targetBlock ? '单块' : '整课'))
                  }}</small
                ></span
              ><span
                class="studio-chip"
                :data-state="job.status === 'failed' ? '失败' : '已保存'"
                >{{
                  job.status === 'running' && !running
                    ? '已中断'
                    : jobStatus[job.status]
                }}</span
              >
            </summary>
            <p class="studio-hint">
              {{ job.calls }} 次请求 ·
              {{
                job.draftRevision ? '生成 v' + job.draftRevision : '无草稿版本'
              }}
              ·
              {{
                job.estimatedUsd === null
                  ? '费用未知'
                  : '估算 US$' + job.estimatedUsd.toFixed(6)
              }}
            </p>
            <p v-if="job.localError" class="studio-error">
              {{ job.localError }}
            </p>
            <div
              v-for="(attempt, index) in job.attempts"
              :key="index"
              class="studio-attempt"
            >
              <p>
                {{ attempt.status }} ·
                {{ attempt.validation || '未进入结构校验'
                }}<template v-if="attempt.response">
                  · HTTP {{ attempt.response.httpStatus }} ·
                  {{ attempt.response.finishReason }}</template
                >
              </p>
              <small
                >{{ attempt.elapsedMs ?? '—' }} ms · Token
                {{ attempt.usage?.input ?? '—' }} →
                {{ attempt.usage?.output ?? '—' }}
                <template v-if="attempt.usage?.reasoning !== undefined">
                  · 推理 {{ attempt.usage.reasoning }}
                </template></small
              >
              <pre v-if="attempt.diagnostic">{{ attempt.diagnostic }}</pre>
              <div class="studio-buttons">
                <button
                  v-if="attempt.response?.rawFile"
                  type="button"
                  @click="showRaw(job, index)"
                >
                  查看原始响应
                </button>
                <button
                  v-if="attempt.response?.errorFile"
                  type="button"
                  @click="showRaw(job, index, 'error')"
                >
                  查看供应商拒绝回执
                </button>
                <button
                  v-if="attempt.response?.envelopeFile"
                  type="button"
                  @click="showRaw(job, index, 'envelope')"
                >
                  查看脱敏响应包络
                </button>
              </div>
            </div>
            <details class="studio-details">
              <summary>请求配置</summary>
              <pre>{{
                JSON.stringify(
                  {
                    options: job.requestOptions,
                    limits: job.limits,
                    id: job.jobId,
                  },
                  null,
                  2,
                )
              }}</pre>
            </details>
          </details>
        </section>
      </main>

      <aside
        id="studio-generation"
        class="studio-tools"
        aria-label="生成与审核"
      >
        <section class="studio-panel">
          <div class="studio-section-head">
            <h2>生成任务</h2>
            <span v-if="busy || running" role="status" class="studio-live"
              >处理中</span
            >
          </div>
          <div class="studio-buttons studio-generate">
            <button
              type="button"
              class="studio-primary"
              :disabled="!canModular"
              :aria-describedby="
                modularReason ? 'studio-modular-reason' : undefined
              "
              @click="generateNextStage"
            >
              {{
                isDeepSeek && nextTrialUnit
                  ? '生成' + nextTrialUnit.label
                  : '模块化生成'
              }}
            </button>
            <button
              type="button"
              :disabled="Boolean(wholeReason)"
              :aria-describedby="
                wholeReason ? 'studio-whole-reason' : undefined
              "
              @click="execute({ kind: 'whole', settings }, '整课草稿已保存')"
            >
              整课生成
            </button>
          </div>
          <p
            v-if="modularReason"
            id="studio-modular-reason"
            class="studio-hint"
          >
            模块化生成 · {{ modularReason }}
          </p>
          <p v-if="wholeReason" id="studio-whole-reason" class="studio-hint">
            整课生成 · {{ wholeReason }}
          </p>
          <p v-if="!isDeepSeek" class="studio-hint">
            Mock 夹具支持第 09 课和 Studio 测试课的整课及模块化生成，第 11
            课支持整课生成。
          </p>
          <details class="studio-details" open>
            <summary>模型与生成参数</summary>
            <div class="studio-settings">
              <label
                >供应商<select v-model="settings.provider" :disabled="busy">
                  <option value="mock">Mock Provider</option>
                  <option value="deepseek">DeepSeek</option>
                </select></label
              >
              <template v-if="settings.provider === 'deepseek'">
                <label
                  >模型<select
                    v-model="settings.model"
                    :disabled="busy || running"
                  >
                    <option>deepseek-flash</option>
                    <option>deepseek-v4-pro</option>
                  </select></label
                >
                <label
                  >思考<select
                    v-model="settings.thinking"
                    :disabled="busy || running"
                  >
                    <option value="none">关闭</option>
                    <option value="low">低</option>
                    <option value="high">高</option>
                    <option value="max">最大</option>
                  </select></label
                >
                <label
                  >输出<select v-model="settings.output" :disabled="allowPaid">
                    <option value="responses-json-schema">
                      Responses · 正文 Markdown / 结构 JSON
                    </option>
                    <option value="chat-json">Chat JSON</option>
                  </select></label
                >
              </template>
              <label
                >输出 Token<input
                  v-model.number="settings.maxTokens"
                  type="number"
                  min="2000"
                  max="10000"
                  step="500"
              /></label>
              <label
                >超时（ms）<input
                  v-model.number="settings.timeout"
                  type="number"
                  min="1000"
                  max="120000"
                  step="1000"
              /></label>
              <label
                >有限重试<input
                  v-model.number="settings.retries"
                  type="number"
                  min="0"
                  max="2"
                  :disabled="isDeepSeek && allowPaid"
              /></label>
              <label v-if="!isDeepSeek" class="studio-check"
                ><input
                  v-model="compact"
                  type="checkbox"
                />合并正文与实验请求</label
              >
              <label v-if="settings.provider === 'mock'" class="studio-check"
                ><input
                  v-model="simulateFailure"
                  type="checkbox"
                />模拟下次实验输出失败</label
              >
            </div>
          </details>
        </section>

        <section class="studio-panel">
          <div class="studio-section-head">
            <h2>模块检查点</h2>
            <span v-if="isDeepSeek && allowPaid"
              >{{ trialCalls }} / 4 次请求</span
            >
            <span v-if="run">{{ run.compact ? '合并' : '独立' }}</span>
          </div>
          <details v-if="run?.planRevision" class="studio-details">
            <summary>教学规划校订记录</summary>
            <ul>
              <li v-for="change in run.planRevision.changes" :key="change">
                {{ change }}
              </li>
            </ul>
          </details>
          <details v-if="run?.unitCorrections" class="studio-details">
            <summary>模块校订记录</summary>
            <ul>
              <template
                v-for="(correction, unit) in run.unitCorrections"
                :key="unit"
              >
                <li v-for="change in correction?.changes" :key="change">
                  {{ units.find(({ id }) => id === unit)?.label }} ·
                  {{ change }}
                </li>
              </template>
            </ul>
          </details>
          <label
            v-if="
              !isDeepSeek &&
              runs.filter((item) => item.id !== trialRunId).length > 1
            "
            >任务<select v-model="runId">
              <option value="">当前任务</option>
              <option
                v-for="item in runs.filter((item) => item.id !== trialRunId)"
                :key="item.id"
                :value="item.id"
              >
                {{ item.id.slice(0, 8) }} · v{{ item.baseRevision }}
              </option>
            </select></label
          >
          <ol class="studio-pipeline">
            <li v-for="unit in units" :key="unit.id">
              <i :data-state="stageStatus(unit.id)" aria-hidden="true"></i>
              <div>
                <strong>{{ unit.label }}</strong><small
                  :data-state="stageStatus(unit.id)"
                  >{{ stageStatus(unit.id) }}</small
                >
              </div>
              <button
                v-if="
                  !isDeepSeek &&
                  run &&
                  unit.id !== 'assembly' &&
                  (unit.id === 'plan' || run.completed.includes('plan'))
                "
                type="button"
                :aria-label="'重新生成' + unit.label"
                :disabled="!canResume"
                @click="modular(run.id, unit.id)"
              >
                重跑
              </button>
            </li>
          </ol>
          <p v-if="run?.assemblyError" class="studio-error">
            {{ run.assemblyError }}
          </p>
          <button
            v-if="!isDeepSeek && !run"
            type="button"
            :disabled="!canModular"
            @click="modular(undefined, 'plan')"
          >
            仅生成教学规划
          </button>
          <button
            v-if="!isDeepSeek && run && !run.assembledRevision"
            type="button"
            :disabled="!canResume"
            @click="modular(run.id)"
          >
            继续剩余阶段
          </button>
        </section>
        <section class="studio-panel">
          <div class="studio-section-head">
            <h2>教学审核</h2>
            <span v-if="phase">{{ phaseNames[phase] }}</span>
          </div>
          <p v-if="draft" class="studio-hint">
            {{
              protectedBlock && phase !== 'draft'
                ? draft.lesson.blocks.length
                : (draft.approvedBlocks?.length ?? 0)
            }}
            / {{ draft.lesson.blocks.length }} 个内容块已锁定
          </p>
          <template v-if="draft">
            <button
              v-if="phase === 'draft' && atLatest"
              type="button"
              :disabled="busy || running"
              @click="
                execute(
                  { kind: 'submit', revision: draft.revision },
                  '已提交教学审核',
                )
              "
            >
              提交教学审核
            </button>
            <template v-if="phase === 'pending_review' && atLatest">
              <button
                type="button"
                :disabled="busy || running"
                @click="
                  execute(
                    { kind: 'approve', revision: draft.revision },
                    '教学审核通过，版本已锁定',
                  )
                "
              >
                审核通过并锁定
              </button>
              <button
                type="button"
                :disabled="busy || running"
                @click="
                  execute(
                    { kind: 'reopen', revision: draft.revision },
                    '已退回草稿',
                  )
                "
              >
                退回编辑
              </button>
            </template>
            <button
              v-if="
                atLatest &&
                phase &&
                ['reviewed', 'published', 'archived'].includes(phase)
              "
              type="button"
              :disabled="busy || running"
              @click="
                execute(
                  { kind: 'fork', revision: draft.revision },
                  '已创建可编辑草稿',
                )
              "
            >
              从当前版本创建草稿
            </button>
            <template v-if="lessonId === testLesson">
              <button
                v-if="phase === 'reviewed'"
                type="button"
                :disabled="busy || running"
                @click="
                  execute(
                    { kind: 'publish', revision: draft.revision },
                    '测试课程已发布',
                  )
                "
              >
                发布测试课程
              </button>
              <button
                v-if="phase === 'published'"
                type="button"
                :disabled="busy || running"
                @click="
                  execute(
                    { kind: 'archive', revision: draft.revision },
                    '已归档公开版本',
                  )
                "
              >
                归档公开版本
              </button>
              <button
                v-if="phase === 'archived'"
                type="button"
                :disabled="busy || running"
                @click="
                  execute(
                    { kind: 'rollback', revision: draft.revision },
                    '已恢复该版本',
                  )
                "
              >
                回滚到此版本
              </button>
              <a
                v-if="phase === 'published'"
                class="button"
                href="/workspace/classroom?course=studio-test"
                >打开正式课堂</a
              >
            </template>
          </template>
          <p v-else class="studio-hint">生成并校验草稿后可提交教学审核。</p>
        </section>
        <section class="studio-panel">
          <div class="studio-section-head">
            <h2>请求计量</h2>
            <span>{{ totals.calls }} 次</span>
          </div>
          <dl class="studio-meter">
            <dt>输入 / 输出</dt>
            <dd>
              {{ totals.input.toLocaleString() }} /
              {{ totals.output.toLocaleString() }}
            </dd>
            <dt>缓存命中</dt>
            <dd>{{ totals.cached.toLocaleString() }}</dd>
            <dt>累计请求耗时</dt>
            <dd>{{ (totals.elapsed / 1000).toFixed(2) }} s</dd>
            <dt>费用估算</dt>
            <dd>
              US${{ totals.cost.toFixed(6) }}{{ totals.incomplete ? ' +' : '' }}
            </dd>
          </dl>
        </section>
      </aside>
    </div>
  </div>
</template>
