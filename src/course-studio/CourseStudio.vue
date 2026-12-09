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
  productionStatus,
} from '../../server/course-generation/studio-history'
import type { checkpointPreview } from '../../server/course-generation/checkpoint-preview'
import type { z } from 'zod'
import {
  draftClassroomUrl,
  draftStorageKey,
  provideDraftLearningScope,
} from '../preview/learning-scope'
import { javascriptContent } from '../teaching/content/javascript'
import LessonRenderer from '../teaching/LessonRenderer.vue'
import type {
  LifecycleAction,
  publicationStatus,
} from '../../server/course-generation/publication'
import type {
  Phase,
  StudioModelTotals,
} from '../../server/course-generation/studio-store'
import type {
  KnowledgeAction,
  KnowledgeSettings,
} from '../../server/course-generation/knowledge-library'
import type { StudioUpdate } from '../../server/course-generation/studio-stream'
import StudioSources, { type LibraryView } from './StudioSources.vue'
import { provideLearningScope } from '../preview/learning-scope'
import StudioBlockEditor from './StudioBlockEditor.vue'
import './studio.css'

type Lesson = Pick<
  GenerationLesson,
  'id' | 'number' | 'title' | 'module' | 'status'
> & { phase?: Phase; production?: ReturnType<typeof productionStatus> }
type PartialPreview = Omit<
  NonNullable<ReturnType<typeof checkpointPreview>>,
  'grading'
>
type Run = ReturnType<typeof studioRuns>[number]
type Action =
  | z.infer<typeof studioAction>
  | { kind: LifecycleAction; revision: number; confirmedActive?: number | null }
  | KnowledgeAction
  | ({ kind: 'quality-review'; revision: number } & QualityInput)
  | { kind: 'checkpoint-edit'; runId: string; blockId: string; text: string }
  | { kind: 'checkpoint-assemble'; runId: string }
type QualityInput = {
  category: 'technical' | 'teaching'
  outcome: 'passed' | 'changes-needed'
  note: string
}
type Correction = {
  runId: string
  unit: Unit
  jobId: string
  attempt: number
  original: string
  text: string
  note: string
  saved?: boolean
}
type CorrectionFeedback = { title: string; detail?: string; failed?: boolean }
type State = {
  draft?: Draft
  phase?: Phase
  revisions: number[]
  versions: { revision: number; phase: Phase }[]
  jobs: Job[]
  runs: Run[]
  trialRunId?: string
  modelTotals: StudioModelTotals
  qualityReviews: (QualityInput & { createdAt: string })[]
  active: boolean
  publication?: Awaited<ReturnType<typeof publicationStatus>>
  production?: Lesson['production']
}
type ReleaseAction = 'publish' | 'rollback' | 'archive'
const releaseLabels: Record<ReleaseAction, string> = {
  publish: '发布正式课节',
  rollback: '回滚到此版本',
  archive: '归档公开版本',
}
const publication = ref<State['publication']>()
const confirmation = ref<{
  kind: ReleaseAction
  revision: number
  confirmedActive: number | null
}>()
type Tab = 'preview' | 'editor' | 'compare' | 'jobs' | 'sources'
const tabs: { id: Tab; label: string }[] = [
  { id: 'preview', label: '课件预览' },
  { id: 'editor', label: '内容编辑' },
  { id: 'sources', label: '参考资料' },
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
const props = defineProps<{ learningUrl: string; authorId: string }>()
const emit = defineEmits<{ sessionChanged: [] }>()
const phaseNames: Record<Phase, string> = {
  draft: '已有草稿',
  pending_review: '待审核',
  reviewed: '已审核',
  published: '已发布',
  archived: '已归档',
}
const phase = ref<Phase>()
const testLesson = ref('')
const pending = new AbortController()
provideLearningScope(props.authorId)
provideDraftLearningScope(
  undefined,
  (query) =>
    route(
      'feedback',
      '&' +
        query +
        (partial.value
          ? '&run=' + partial.value.runId
          : '&revision=' + draft.value?.revision),
    ),
  (key) =>
    draftStorageKey(
      props.authorId,
      lessonId.value,
      partial.value?.runId ?? draft.value?.revision,
      key,
    ),
)
const lessons = ref<Lesson[]>([])
const allowPaid = ref(false)
const sessionError = ref('')
const lessonId = ref('lesson-09')
const draft = ref<Draft>()
const checkpoint = ref<PartialPreview>()
const taskResult = ref('')
const revisions = ref<number[]>([])
const versionPhases = ref<Record<number, Phase>>({})
const jobs = ref<Job[]>([])
const modelTotals = ref<StudioModelTotals>()
const trialRunId = ref<string>()
const library = ref<LibraryView>()
const qualityReviews = ref<State['qualityReviews']>([])
const qualityInput = ref<QualityInput>({
  category: 'technical',
  outcome: 'passed',
  note: '',
})
const task = ref('')
const taskAttached = ref(false)
const cancelling = ref(false)
const live = ref<Extract<StudioUpdate, { type: 'progress' }>>()
const retrieval = ref<Extract<StudioUpdate, { type: 'retrieval' }>>()
const receivedText = ref('')
const advanced = ref(false)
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
const initialEditor = ref('')
const blockEdits = ref<Record<string, string>>({})
const editor = computed({
  get: () => blockEdits.value[blockId.value] ?? initialEditor.value,
  set: (text: string) => {
    if (text === initialEditor.value) delete blockEdits.value[blockId.value]
    else blockEdits.value[blockId.value] = text
  },
})
const editCount = computed(() => Object.keys(blockEdits.value).length)
const compareOptions = computed(() =>
  revisions.value.filter((item) => item !== draft.value?.revision),
)
const correction = ref<Correction>()
const correctionFeedback = ref<CorrectionFeedback>()
const correctionHeading = ref<HTMLElement>()
const correctionFile = ref<HTMLInputElement>()
const correctionLimit = 40_000
const raw = ref<{ text: string; parseError?: string }>()
const settings = ref<Settings>({
  provider: 'deepseek',
  model: 'deepseek-flash',
  thinking: 'none',
  output: 'responses-json-schema',
  maxTokens: 6000,
  timeout: 300000,
  retries: 0,
})
const knowledge = ref<KnowledgeSettings>({
  mode: 'auto',
  searches: 1,
  fetches: 2,
  documents: 3,
  contextBytes: 3000,
})
const stageSettings = ref<
  Record<Unit, Pick<Settings, 'model' | 'thinking' | 'maxTokens'>>
>({
  plan: { model: 'deepseek-flash', thinking: 'none', maxTokens: 2000 },
  body: { model: 'deepseek-v4-pro', thinking: 'none', maxTokens: 4000 },
  lab: { model: 'deepseek-v4-pro', thinking: 'none', maxTokens: 4000 },
  assessment: { model: 'deepseek-v4-pro', thinking: 'none', maxTokens: 4000 },
})
const profileKey =
  'course-studio:generation-settings:v1:' + encodeURIComponent(props.authorId)
function loadProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(profileKey) ?? 'null')
    if (!saved) return
    settings.value = {
      ...settings.value,
      ...saved.settings,
      provider: 'deepseek',
    }
    knowledge.value = { ...knowledge.value, ...saved.knowledge }
    for (const { id } of units) {
      if (id !== 'assembly')
        stageSettings.value[id] = {
          ...stageSettings.value[id],
          ...saved.stages?.[id],
        }
    }
  } catch {
    // A missing or unreadable browser preference leaves the defaults in use.
  }
}
function saveProfile() {
  error.value = ''
  notice.value = ''
  if (parameterError.value) {
    error.value = parameterError.value
    return
  }
  try {
    localStorage.setItem(
      profileKey,
      JSON.stringify({
        settings: settings.value,
        knowledge: knowledge.value,
        stages: stageSettings.value,
      }),
    )
    notice.value = '已保存此浏览器的常用配置。'
  } catch {
    error.value = '浏览器无法保存常用配置。'
  }
}
const liveLabels = {
  connected: '正在接收',
  reasoning: '推理中',
  tool: '工具事件',
  text: '接收正文',
  terminal: '已收到结束回执',
}
const compact = ref(false)
const simulateFailure = ref(false)
const hash = ref(location.hash.slice(1))
const lesson = computed(() =>
  lessons.value.find((item) => item.id === lessonId.value),
)
const modules = computed(() =>
  formalLessons.value.reduce(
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
const developerLesson = computed(() =>
  lessons.value.find(({ id }) => id === testLesson.value),
)
const matchingRuns = computed(() =>
  runs.value.filter(
    (item) =>
      (item.provider ??
        jobs.value.find(({ runId }) => runId === item.id)?.provider) ===
      settings.value.provider,
  ),
)
const run = computed(
  () =>
    matchingRuns.value.find((item) => item.id === runId.value) ??
    matchingRuns.value.find(
      (item) => item.baseRevision === (revisions.value[0] ?? 0),
    ) ??
    matchingRuns.value.find(({ id }) => id === draft.value?.modularRun),
)
watch(
  () => settings.value.provider,
  () => {
    runId.value = ''
    correction.value = undefined
  },
)
function lessonStatus(entry: Lesson) {
  if (entry.production) return entry.production
  if (entry.phase && entry.phase !== 'archived') return phaseNames[entry.phase]
  return !entry.phase &&
    entry.status.includes('已开放') &&
    !entry.status.includes('预习')
    ? '已发布'
    : '尚未制作'
}
const nextUnit = computed(() =>
  units.find(
    ({ id }) => id !== 'assembly' && !run.value?.completed.includes(id),
  ),
)
const partial = computed(() =>
  !revision.value &&
  !run.value?.assembledRevision &&
  checkpoint.value?.runId === run.value?.id
    ? checkpoint.value
    : undefined,
)
const blocks = computed(() =>
  partial.value
    ? (partial.value.lesson?.blocks ?? [])
    : (draft.value?.lesson.blocks ?? []),
)
const blockIndex = computed(() =>
  blocks.value.findIndex(({ id }) => id === blockId.value),
)
const blockStage = (index: number) =>
  partial.value?.items.find(({ id }) => id === blocks.value[index]?.id)
    ?.stage ?? draft.value?.stages[index]
const selectedBlock = computed(() => blocks.value[blockIndex.value])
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
const parameterError = computed(() => {
  if (
    [
      settings.value.maxTokens,
      ...Object.values(stageSettings.value).map(({ maxTokens }) => maxTokens),
    ].some(
      (value) =>
        typeof value !== 'number' ||
        !Number.isInteger(value) ||
        value < 2000 ||
        value > 10000,
    ) ||
    !Number.isInteger(settings.value.timeout) ||
    settings.value.timeout < 1000 ||
    settings.value.timeout > 300000 ||
    !Number.isInteger(settings.value.retries) ||
    settings.value.retries < 0 ||
    settings.value.retries > 2
  )
    return '请填写有效的输出 Token（2000–10000）、总时限（1000–300000 ms）和重试次数（0–2）。'
  if (
    !(
      [
        [knowledge.value.searches, 0, 2],
        [knowledge.value.fetches, 0, 4],
        [knowledge.value.documents, 1, 4],
        [knowledge.value.contextBytes, 500, 6000],
      ] as const
    ).every(
      ([value, min, max]) =>
        Number.isInteger(value) && value >= min && value <= max,
    )
  )
    return '请检查资料预算中的数值范围。'
  return ''
})
const generationReason = computed(() => {
  if (busy.value || running.value) return '工作台正在处理任务，请等待任务结束。'
  if (!atLatest.value || revision.value)
    return '当前在查看历史版本，请切换到最新版。'
  if (parameterError.value) return parameterError.value
  if (!isDeepSeek.value)
    return ['lesson-09', 'scope', testLesson.value].includes(lessonId.value)
      ? ''
      : '此课节没有 Mock 夹具，请选择下方列出的测试课节。'
  if (lessonId.value === testLesson.value) return '开发测试课程使用 Mock。'
  if (!allowPaid.value)
    return 'DeepSeek 需要本机开发服务和服务端 DEEPSEEK_API_KEY。'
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
    ? 'DeepSeek 按模块生成，全部完成后可离线组装。'
    : generationReason.value || draftLockReason.value,
)
const regenerateReason = computed(() =>
  isDeepSeek.value
    ? 'DeepSeek 按模块生成。可以在内容编辑中保存局部修订。'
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
  if (!id || id === lessonId.value || tab.value !== 'preview') return
  return javascriptContent.modules
    .flatMap(({ lessons }) => lessons)
    .find((item) => item.id === id)
})
const preview = computed(() =>
  reference.value
    ? { ...reference.value, actions: undefined }
    : partial.value
      ? partial.value.lesson
      : draft.value?.lesson,
)
const canEditCheckpoint = computed(
  () =>
    !busy.value &&
    !running.value &&
    !protectedDraft.value &&
    !revision.value &&
    run.value &&
    !run.value.assembledRevision &&
    run.value.baseRevision === (revisions.value[0] ?? 0),
)
const editorReadonly = computed(() =>
  partial.value
    ? !canEditCheckpoint.value ||
      !partial.value.items.some(
        ({ id, editable }) => id === blockId.value && editable,
      )
    : !atLatest.value || Boolean(protectedBlock.value),
)
const totals = computed(() => ({
  calls: 0,
  input: 0,
  output: 0,
  cached: 0,
  missed: 0,
  missingUsage: 0,
  missingCache: 0,
  modelCny: 0,
  elapsed: 0,
  cost: 0,
  incomplete: false,
  ...modelTotals.value,
  retrievalCalls: library.value?.totals.calls ?? 0,
  retrievalCny: library.value?.totals.knownCny ?? 0,
  missingRetrieval: library.value?.totals.unknown ?? 0,
}))

function blockTitle(block: NonNullable<Draft['lesson']['blocks'][number]>) {
  if (block.type === 'coding-challenge') return block.challenge.title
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
  publication.value = state.publication
  if (!selected)
    lessons.value = lessons.value.map((entry) =>
      entry.id === target
        ? { ...entry, phase: state.phase, production: state.production }
        : entry,
    )
  qualityReviews.value = state.qualityReviews
  running.value = state.active
  if (selected) return
  revisions.value = state.revisions
  versionPhases.value = Object.fromEntries(
    state.versions.map(({ revision, phase }) => [revision, phase]),
  )
  jobs.value = state.jobs
  modelTotals.value = state.modelTotals
  trialRunId.value = state.trialRunId
  runs.value = state.runs
  await refreshCheckpoint()
}
let checkpointRequest = 0
async function refreshCheckpoint() {
  const target = lessonId.value
  const current = run.value
  const request = ++checkpointRequest
  if (
    !current ||
    revision.value ||
    current.assembledRevision ||
    !current.completed.includes('plan')
  ) {
    checkpoint.value = undefined
    return
  }
  const result = await api<PartialPreview>(
    route('checkpoint', '&run=' + current.id),
  )
  if (
    request === checkpointRequest &&
    target === lessonId.value &&
    !revision.value &&
    current.id === run.value?.id &&
    JSON.stringify(result) !== JSON.stringify(checkpoint.value)
  )
    checkpoint.value = result
}
async function refreshLibrary() {
  const lesson = lessonId.value
  const result = await api<LibraryView>(route('sources'))
  if (lesson === lessonId.value) library.value = result
}
let timer: ReturnType<typeof setInterval> | undefined
let polling = false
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
    loadProfile()
    testLesson.value = catalog.testLesson
    document.title = 'Course Studio · Tech from the Inside Out'
    lessons.value = catalog.lessons
    allowPaid.value = catalog.allowPaid
    const query = new URLSearchParams(location.search)
    const initialLesson = catalog.lessons.find(
      ({ id }) => id === query.get('lesson'),
    )
    if (initialLesson) lessonId.value = initialLesson.id
    settings.value.provider =
      lessonId.value === testLesson.value ? 'mock' : 'deepseek'
    const initialTab = tabs.find(({ id }) => id === query.get('tab'))
    if (initialTab) tab.value = initialTab.id
    const initialRevision = Number(query.get('revision'))
    if (Number.isInteger(initialRevision) && initialRevision > 0) {
      await refresh()
      if (revisions.value.includes(initialRevision))
        revision.value = initialRevision
    }
    const initialRun = query.get('run')
    if (initialRun) runId.value = initialRun
    watch([lessonId, tab, revision, runId], () => {
      const url = new URL(location.href)
      url.searchParams.set('lesson', lessonId.value)
      url.searchParams.set('tab', tab.value)
      if (revision.value)
        url.searchParams.set('revision', String(revision.value))
      else url.searchParams.delete('revision')
      if (runId.value) url.searchParams.set('run', runId.value)
      else url.searchParams.delete('run')
      history.replaceState(null, '', url)
    })
    await Promise.all([refresh(), refreshLibrary()])
    if (pending.signal.aborted) return
    timer = setInterval(() => {
      if (busy.value || !running.value || polling) return
      polling = true
      void refresh()
        .catch(() => {})
        .finally(() => {
          polling = false
        })
    }, 1500)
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
  settings.value.provider = id === testLesson.value ? 'mock' : 'deepseek'
  revision.value = undefined
  compareRevision.value = undefined
  compareDraft.value = undefined
  draft.value = undefined
  checkpoint.value = undefined
  taskResult.value = ''
  phase.value = undefined
  publication.value = undefined
  confirmation.value = undefined
  revisions.value = []
  versionPhases.value = {}
  jobs.value = []
  modelTotals.value = undefined
  trialRunId.value = undefined
  library.value = undefined
  qualityReviews.value = []
  receivedText.value = ''
  live.value = undefined
  retrieval.value = undefined
  runs.value = []
  runId.value = ''
  correction.value = undefined
  revalidation.value = ''
  raw.value = undefined
  error.value = ''
  notice.value = ''
  if (location.hash)
    history.replaceState(null, '', location.pathname + location.search)
  hash.value = ''
  void safeRefresh()
  void refreshLibrary().catch((cause: Error) => {
    error.value = cause.message
  })
}
watch(runId, () => {
  correction.value = undefined
  revalidation.value = ''
  void refreshCheckpoint().catch((cause: Error) => {
    error.value = cause.message
  })
})
watch(blocks, (value) => {
  if (!value.some(({ id }) => id === blockId.value))
    blockId.value = value[0]?.id ?? ''
})
watch(
  [lessonId, () => draft.value?.revision, () => partial.value?.runId],
  () => {
    blockEdits.value = {}
  },
)
watch(compareOptions, (options) => {
  if (compareRevision.value && !options.includes(compareRevision.value))
    compareRevision.value = undefined
})
watch([draft, checkpoint, blockId], () => {
  advanced.value = false
  const current = draft.value,
    block = selectedBlock.value
  if (!block) {
    initialEditor.value = ''
    return
  }
  initialEditor.value = JSON.stringify(
    {
      schemaVersion: current?.schemaVersion ?? 1,
      capabilityGaps: [],
      item: {
        stage: blockStage(blockIndex.value),
        block,
        ...('questionId' in block && {
          correctOption: !partial.value
            ? current?.grading[block.questionId]
            : undefined,
        }),
        ...((block.type === 'practice' || 'questionId' in block) && {
          objectiveIndices: current?.objectiveCoverage?.[block.id] ?? [0],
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
    const options = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(action),
    }
    if (
      action.kind === 'modular' ||
      action.kind === 'whole' ||
      action.kind === 'regenerate'
    )
      await watchTask(options)
    else {
      const { result } = await api<{
        result?: Omit<Extract<StudioUpdate, { type: 'retrieval' }>, 'type'>
      }>(
        route(
          'action',
          action.kind.startsWith('source-')
            ? '&provider=' + settings.value.provider
            : '',
        ),
        options,
      )
      if (action.kind === 'source-search' && result)
        retrieval.value = { ...result, type: 'retrieval' }
    }
    if (!action.kind.startsWith('source-')) revision.value = undefined
    if (action.kind === 'checkpoint-edit')
      delete blockEdits.value[action.blockId]
    if (action.kind === 'modular' && !action.runId) runId.value = ''
    await Promise.all([refresh(), refreshLibrary()])
    if (pending.signal.aborted) return
    notice.value = label
  } catch (cause) {
    error.value = (cause as Error).message
  } finally {
    if (error.value) {
      await safeRefresh()
      await refreshLibrary().catch(() => {})
    }
    busy.value = false
  }
}

watch([lessonId, revision, () => publication.value?.active], () => {
  confirmation.value = undefined
})

function confirmRelease() {
  if (!confirmation.value) return
  const action = confirmation.value
  confirmation.value = undefined
  const message = {
    publish: '正式课节已发布',
    rollback: '已恢复该版本',
    archive: '已归档公开版本',
  }
  void execute(action, message[action.kind])
}
async function watchTask(options: RequestInit) {
  task.value = crypto.randomUUID()
  live.value = undefined
  retrieval.value = undefined
  receivedText.value = ''
  taskResult.value = ''
  let saved = false
  try {
    const response = await fetch(route('action', '&task=' + task.value), {
      ...options,
      signal: pending.signal,
    })
    if (response.status === 401 || response.status === 403)
      emit('sessionChanged')
    if (!response.ok) throw new Error((await response.json()).error)
    taskAttached.value = true
    const reader = response.body
      ?.pipeThrough(new TextDecoderStream())
      .getReader()
    if (!reader) throw new Error('无法读取任务流。')
    let buffer = ''
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += value
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) {
          const update = JSON.parse(line) as StudioUpdate
          if (update.type === 'error') {
            taskResult.value = cancelling.value ? '已取消' : '生成失败'
            throw new Error(update.error)
          }
          if (update.type === 'saved') saved = true
          if (update.type === 'retrieval') retrieval.value = update
          if (update.type === 'progress') {
            if (
              update.unit !== live.value?.unit ||
              update.progress.outputLength === 0
            )
              receivedText.value = ''
            receivedText.value += update.progress.delta ?? ''
            live.value = update
          }
        }
      }
    } finally {
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }
    if (!saved) throw new Error('连接中断，任务回执待确认。请查看生成记录。')
    taskResult.value = '结果已保存'
  } catch (error) {
    if (!taskResult.value) taskResult.value = '任务连接结束'
    throw error
  } finally {
    task.value = ''
    taskAttached.value = false
    cancelling.value = false
  }
}
async function cancelTask() {
  cancelling.value = true
  try {
    await api(route('cancel', '&task=' + task.value), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
  } catch (cause) {
    if (task.value) error.value = (cause as Error).message
    cancelling.value = false
  }
}
function modular(id?: string, only?: Unit) {
  const fault = !isDeepSeek.value && !id && simulateFailure.value
  simulateFailure.value = false
  if (!id) runId.value = ''
  void execute(
    {
      kind: 'modular',
      settings: {
        ...settings.value,
        knowledge: knowledge.value,
        stages: stageSettings.value,
      },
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
  const unit = nextUnit.value?.id
  if (unit && unit !== 'assembly') modular(run.value?.id, unit)
  else if (run.value && canEditCheckpoint.value)
    void execute(
      { kind: 'checkpoint-assemble', runId: run.value.id },
      '已组装完整课件草稿，可提交审核',
    )
}
function saveContentBlock() {
  if (partial.value) {
    if (!editorReadonly.value && blockEdits.value[blockId.value] !== undefined)
      void execute(
        {
          kind: 'checkpoint-edit',
          runId: partial.value.runId,
          blockId: blockId.value,
          text: editor.value,
        },
        '检查点正文修订已保存，原生成记录已保留',
      )
  } else if (draft.value && editCount.value) {
    void execute(
      {
        kind: 'edit-blocks',
        revision: draft.value.revision,
        edits: Object.entries(blockEdits.value).map(([blockId, text]) => ({
          blockId,
          text,
        })),
      },
      '已保存修订，课件预览已更新',
    )
  }
}
function stageJob(unit: Unit | 'assembly') {
  if (unit === 'assembly' || !run.value) return
  return jobs.value.find(
    (job) =>
      job.runId === run.value?.id &&
      (job.unit === unit ||
        (job.unit === 'body-and-lab' && (unit === 'lab' || unit === 'body'))),
  )
}
function failedModule(unit: Unit | 'assembly') {
  if (unit === 'assembly' || !run.value || run.value.completed.includes(unit))
    return
  return jobs.value.find(
    (job) =>
      job.runId === run.value?.id &&
      job.unit === unit &&
      job.status === 'failed' &&
      job.attempts.some((attempt) => attempt.response?.rawFile),
  )
}
const currentFailure = computed(() => {
  const unit = nextUnit.value?.id
  if (!unit || unit === 'assembly') return
  const job = stageJob(unit)
  if (job?.status !== 'failed') return
  const attempt = job.attempts.at(-1)
  return { unit, job, attempt }
})
const validationLabel: Record<string, string> = {
  'schema-error': '结构校验失败',
  'json-error': 'JSON 格式错误',
  'rules-error': '模块规则校验失败',
}
function diagnosticText(diagnostic?: string) {
  if (diagnostic === 'scenarios: too_big')
    return 'scenarios · 方案数超出当时的 Schema 上限。当前通用轨迹支持 2 至 4 个方案，可离线重验。'
  return diagnostic
    ?.replace(/^(.*): too_big$/gm, '$1 · 超出当时的上限 (too_big)')
    .replace(/^(.*): invalid_type$/gm, '$1 · 字段缺失或类型不符 (invalid_type)')
}
const revalidation = ref('')
function lastRawAttempt(job: Job) {
  return job.attempts
    .map(({ response }) => Boolean(response?.rawFile))
    .lastIndexOf(true)
}
function showFailureRaw(job: Job) {
  tab.value = 'jobs'
  void showRaw(job, lastRawAttempt(job))
}
function recoverableUnit(job: Job) {
  const unit = units.find(({ id }) => id === job.unit)?.id
  if (
    unit &&
    unit !== 'assembly' &&
    job.status === 'failed' &&
    job.provider === 'deepseek' &&
    job.runId === run.value?.id &&
    !run.value?.completed.includes(unit)
  )
    return unit
}
async function revalidate(unit: Unit) {
  const job = failedModule(unit)
  if (!job || !run.value) return
  const id = run.value.id
  busy.value = true
  error.value = ''
  revalidation.value = '正在校验原始响应…'
  try {
    const { result } = await postModuleCorrection({
      kind: 'unit-revalidate',
      runId: id,
      unit,
      jobId: job.jobId,
      attempt: lastRawAttempt(job),
    })
    if (run.value?.id === id)
      revalidation.value = result.passed
        ? '通过当前结构和模块规则。请核对教学内容与执行轨迹，结果尚未附加到检查点。'
        : [validationLabel[result.validation ?? ''], result.diagnostic]
            .filter(Boolean)
            .join(' · ')
  } catch (cause) {
    revalidation.value = '校验失败：' + (cause as Error).message
  } finally {
    busy.value = false
  }
}
async function openCorrection(
  unit: Unit,
  job = failedModule(unit),
  suppliedAttempt?: number,
) {
  if (!job || !run.value || !canEditCheckpoint.value) return
  const attempt = suppliedAttempt ?? lastRawAttempt(job)
  const target = lessonId.value
  const selected = run.value.id
  busy.value = true
  error.value = ''
  try {
    revalidation.value = ''
    const { raw } = await api<{ raw: string }>(
      route('raw', '&job=' + job.jobId + '&attempt=' + attempt),
    )
    if (lessonId.value !== target || run.value?.id !== selected) return
    correctionFeedback.value = undefined
    correction.value = {
      runId: selected,
      unit,
      jobId: job.jobId,
      attempt,
      original: raw,
      text: raw,
      note: '',
    }
    await nextTick()
    correctionHeading.value?.focus()
  } catch (cause) {
    error.value = (cause as Error).message
  } finally {
    busy.value = false
  }
}
function recoverJob(job: Job, attempt: number) {
  const unit = recoverableUnit(job)
  if (unit) void openCorrection(unit, job, attempt)
}
function postModuleCorrection(
  action: Pick<Correction, 'runId' | 'unit' | 'jobId' | 'attempt'> & {
    kind: 'unit-revalidate' | 'unit-correction'
    text?: string
    note?: string
  },
) {
  return api<{
    result: {
      passed: boolean
      validation?: string
      diagnostic?: string
      saved?: boolean
    }
  }>(route('action'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(action),
  })
}
function updateCorrectionText(text: string) {
  if (!correction.value) return
  correction.value.text = text
  correctionFeedback.value = undefined
}
function formatCorrection() {
  if (!correction.value) return
  try {
    const input = correction.value.text.trim()
    const json =
      input.match(/^```json[ \t]*\r?\n([\s\S]*?)\r?\n```$/i)?.[1] ?? input
    const formatted = JSON.stringify(JSON.parse(json), null, 2)
    if (formatted.length > correctionLimit)
      throw new Error('格式化结果超过 40000 个字符。')
    updateCorrectionText(formatted)
    correctionFeedback.value = { title: 'JSON 已格式化' }
  } catch (cause) {
    correctionFeedback.value = {
      title: '格式化失败',
      detail: (cause as Error).message,
      failed: true,
    }
  }
}
async function importCorrection(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const current = correction.value
  if (!file || !current || !canEditCheckpoint.value) return
  busy.value = true
  try {
    if (file.size > correctionLimit * 3 + 3)
      throw new Error('文件超过模块大小限制。')
    const text = await file.text()
    if (!text.trim() || text.length > correctionLimit)
      throw new Error('文件须包含 1 至 40000 个字符。')
    if (current !== correction.value) return
    updateCorrectionText(text)
    correctionFeedback.value = { title: 'JSON 文件已导入', detail: file.name }
  } catch (cause) {
    if (current === correction.value)
      correctionFeedback.value = {
        title: '导入失败',
        detail: (cause as Error).message,
        failed: true,
      }
  } finally {
    busy.value = false
  }
}
async function submitCorrection(save: boolean) {
  const current = correction.value
  if (!current || !canEditCheckpoint.value || current.saved) return
  const failureTitle = save ? '保存失败' : '校验失败'
  busy.value = true
  correctionFeedback.value = { title: save ? '正在保存…' : '正在校验…' }
  try {
    const { runId, unit, jobId, attempt, text, note } = current
    const { result } = await postModuleCorrection({
      kind: save ? 'unit-correction' : 'unit-revalidate',
      runId,
      unit,
      jobId,
      attempt,
      text,
      ...(save && { note }),
    })
    if (current !== correction.value) return
    if (!result.passed) {
      correctionFeedback.value = {
        title: failureTitle,
        detail: [validationLabel[result.validation ?? ''], result.diagnostic]
          .filter(Boolean)
          .join('\n'),
        failed: true,
      }
      return
    }
    if (!save) {
      correctionFeedback.value = {
        title: '校验通过',
        detail: '可以核对教学内容后保存到检查点。',
      }
      return
    }
    if (!result.saved) throw new Error('接口未返回保存确认。')
    current.saved = true
    correctionFeedback.value = {
      title: '模块校订已保存',
      detail: '正在刷新检查点和课件预览…',
    }
    await refresh()
    if (current !== correction.value) return
    tab.value = 'preview'
    hash.value = ''
    correctionFeedback.value = {
      title: '模块校订已保存',
      detail: '检查点、预览与课节进度已更新。原始生成记录已保留。',
    }
    await nextTick()
    correctionHeading.value?.focus()
  } catch (cause) {
    if (current === correction.value)
      correctionFeedback.value = {
        title: current.saved ? '模块已保存，刷新失败' : failureTitle,
        detail: (cause as Error).message,
        failed: true,
      }
  } finally {
    busy.value = false
  }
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
  if (current.unitCorrections?.[id])
    return current.unitCorrections[id]?.method === 'deterministic-revalidation'
      ? '已重验'
      : '已校订'
  const job = stageJob(id)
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
                {{ entry.title }} · {{ lessonStatus(entry) }}
              </option>
            </optgroup>
            <optgroup v-if="developerLesson" label="开发测试">
              <option :value="developerLesson.id">
                {{ developerLesson.title }}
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
              :class="{ 'studio-outline-unumbered': entry.id === testLesson }"
              @click="chooseLesson(entry.id)"
            >
              <span v-if="entry.id !== testLesson">{{ entry.number }}</span>{{
                entry.title
              }}<small class="studio-outline-status">{{
                lessonStatus(entry)
              }}</small>
            </button>
          </details>
          <details
            v-if="developerLesson"
            :open="lessonId === developerLesson.id"
          >
            <summary>开发测试</summary>
            <button
              type="button"
              class="studio-outline-unumbered"
              :disabled="busy"
              :aria-current="
                lessonId === developerLesson.id ? 'page' : undefined
              "
              @click="chooseLesson(developerLesson.id)"
            >
              {{ developerLesson.title
              }}<small class="studio-outline-status">{{
                lessonStatus(developerLesson)
              }}</small>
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
              <template v-if="draft.authoredBy"
                >作者制作（{{ draft.authoredBy }}） ·
              </template>
              {{
                draft.origin === 'edited'
                  ? '离线校订 · '
                  : draft.origin === 'author-edit'
                    ? '作者修订 · '
                    : draft.origin === 'deterministic-revalidation'
                      ? '原文重验 · '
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

        <section
          v-if="correction"
          id="studio-correction"
          class="studio-panel studio-correction"
          aria-labelledby="studio-correction-title"
        >
          <div class="studio-section-head">
            <h2
              id="studio-correction-title"
              ref="correctionHeading"
              tabindex="-1"
            >
              模块校订 ·
              {{ units.find(({ id }) => id === correction?.unit)?.label }}
            </h2>
            <button
              type="button"
              :disabled="busy"
              @click="correction = undefined"
            >
              关闭
            </button>
          </div>
          <form
            v-if="!correction.saved"
            class="studio-fields"
            :aria-busy="busy"
            @submit.prevent="submitCorrection(true)"
          >
            <p class="studio-hint studio-break">
              来源任务 {{ correction.jobId }}
            </p>
            <div class="studio-buttons">
              <template v-if="correction.unit !== 'body'">
                <button
                  type="button"
                  :disabled="busy"
                  @click="formatCorrection"
                >
                  格式化 JSON
                </button>
                <input
                  ref="correctionFile"
                  type="file"
                  accept=".json,application/json"
                  aria-label="导入本地 JSON 文件"
                  hidden
                  @change="importCorrection"
                />
                <button
                  type="button"
                  :disabled="busy"
                  @click="correctionFile?.click()"
                >
                  导入本地 JSON 文件
                </button>
              </template>
              <button
                type="button"
                :disabled="busy || correction.text === correction.original"
                @click="updateCorrectionText(correction.original)"
              >
                恢复原始响应
              </button>
            </div>
            <label>
              模块校订内容
              <textarea
                class="studio-field-code"
                :value="correction.text"
                :disabled="busy"
                :maxlength="correctionLimit"
                rows="12"
                spellcheck="false"
                wrap="off"
                required
                @input="
                  updateCorrectionText(
                    ($event.target as HTMLTextAreaElement).value,
                  )
                "
              />
            </label>
            <label class="studio-correction-note">
              校订说明
              <textarea
                v-model.trim="correction.note"
                :disabled="busy"
                rows="2"
                maxlength="600"
                placeholder="说明修改内容及核对依据"
                required
              />
            </label>
            <div class="studio-buttons">
              <button
                type="button"
                :disabled="!canEditCheckpoint || !correction.text.trim()"
                @click="submitCorrection(false)"
              >
                离线校验当前文本
              </button>
              <button
                class="studio-primary"
                type="submit"
                :disabled="
                  !canEditCheckpoint ||
                  !correction.text.trim() ||
                  !correction.note
                "
              >
                保存模块校订
              </button>
            </div>
          </form>
          <div
            v-if="correctionFeedback"
            class="studio-message studio-correction-feedback"
            :class="{ 'studio-error': correctionFeedback.failed }"
            :role="correctionFeedback.failed ? 'alert' : 'status'"
          >
            <strong>{{ correctionFeedback.title }}</strong>
            <p v-if="correctionFeedback.detail">
              {{ correctionFeedback.detail }}
            </p>
          </div>
        </section>

        <section v-if="tab === 'preview'" class="studio-work">
          <section
            v-if="partial && !reference"
            class="studio-panel"
            aria-label="未完成课件"
          >
            <h2>未完成课件 · 阶段预览</h2>
            <p>
              已保存 {{ run?.completed.length }} / 4
              个模块。完整课件组装后才可提交审核。
            </p>
            <details :open="!preview">
              <summary>教学规划</summary>
              <p>预计 {{ partial.plan.durationMinutes }} 分钟</p>
              <p>{{ partial.plan.scenario }}</p>
              <ul>
                <li v-for="objective in partial.objectives" :key="objective">
                  {{ objective }}
                </li>
              </ul>
              <p v-if="partial.plan.priorKnowledge.length">
                先备知识 {{ partial.plan.priorKnowledge.join('、') }}
              </p>
            </details>
            <button v-if="blocks.length" type="button" @click="tab = 'editor'">
              编辑已保存正文
            </button>
          </section>
          <div v-if="preview" class="studio-renderer">
            <a v-if="reference" :href="'#' + lessonId">返回当前课节</a>
            <a
              v-else-if="draft && !partial"
              class="button secondary"
              :href="draftClassroomUrl(lessonId, draft.revision)"
              >在学习课堂预览此版本</a
            >
            <LessonRenderer
              :key="preview.id + '-' + (partial?.runId ?? draft?.revision)"
              :lesson="preview"
              :draft-revision="
                !reference && !partial ? draft?.revision : undefined
              "
              :course="course"
              :module-title="reference ? '参考课节' : (lesson?.module ?? '')"
              :lesson-number="Number(lesson?.number)"
              :preview="Boolean(reference)"
              :completed="false"
              :track-completion="false"
              :labelled-by="reference ? undefined : 'studio-lesson-title'"
            />
          </div>
          <p v-else-if="!partial" class="studio-empty">
            此课节暂无草稿。使用生成面板创建第一个版本。
          </p>
        </section>

        <section v-else-if="tab === 'editor'" class="studio-work">
          <template v-if="selectedBlock">
            <div class="studio-section-head">
              <h2>内容块</h2>
              <span
                >{{ partial ? '检查点' : '草稿' }} ·
                {{ blocks.length }} 个块</span
              >
            </div>
            <label
              >定位内容块
              <select v-model="blockId">
                <option
                  v-for="(block, index) in blocks"
                  :key="block.id"
                  :value="block.id"
                >
                  {{ stageNames[blockStage(index) ?? ''] }} ·
                  {{ blockTitle(block) }}
                </option>
              </select>
            </label>
            <label class="studio-check">
              <input v-model="advanced" type="checkbox" />高级 JSON
            </label>
            <label v-if="advanced" class="studio-code-label"
              >结构化内容（JSON）
              <textarea
                v-model="editor"
                :readonly="editorReadonly || busy || running"
                rows="17"
                spellcheck="false"
              ></textarea>
            </label>
            <StudioBlockEditor
              v-else
              :key="blockId"
              v-model="editor"
              :block="selectedBlock"
              :readonly="editorReadonly || busy || running"
            />
            <div class="studio-buttons">
              <button
                type="button"
                class="studio-primary"
                :disabled="
                  busy ||
                  running ||
                  (partial
                    ? editorReadonly || blockEdits[blockId] === undefined
                    : !atLatest || phase !== 'draft' || !editCount)
                "
                @click="saveContentBlock"
              >
                保存修订<span v-if="!partial && editCount">
                  · {{ editCount }} 个块</span
                >
              </button>
              <button
                v-if="draft && !partial"
                type="button"
                :disabled="Boolean(regenerateReason) || Boolean(editCount)"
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
                v-if="!partial && regenerateReason"
                id="studio-regenerate-reason"
                class="studio-hint"
              >
                {{ regenerateReason }}
              </p>
              <button
                v-if="draft && !partial"
                type="button"
                :disabled="
                  busy ||
                  running ||
                  !atLatest ||
                  protectedBlock ||
                  Boolean(editCount)
                "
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
            <p v-if="partial" class="studio-hint">
              检查点可修订正文与代码。实验和测评在组装后可用完整课件编辑器修改。
            </p>
            <p v-else-if="protectedBlock" class="studio-hint">
              此块当前已锁定。
            </p>
          </template>
          <p v-else class="studio-empty">正文完成后即可编辑内容块。</p>
        </section>

        <StudioSources
          v-else-if="tab === 'sources'"
          :key="lessonId"
          :library="library"
          :settings="knowledge"
          :references="draft?.generation?.references"
          :revision="draft?.revision"
          :disabled="busy || running"
          @action="execute($event, '资料库已更新')"
        />

        <section v-else-if="tab === 'compare'" class="studio-work">
          <div class="studio-section-head">
            <h2>比较草稿</h2>
            <span v-if="draft">当前 v{{ draft.revision }}</span>
          </div>
          <p v-if="!compareOptions.length" class="studio-empty">
            {{
              draft
                ? '目前只有一个版本。保存新的修订后即可比较。'
                : '保存至少两个课件版本后即可比较。'
            }}
          </p>
          <label v-else
            >基准版本
            <select v-model="compareRevision">
              <option :value="undefined">选择版本</option>
              <option
                v-for="version in compareOptions"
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
          <details
            v-for="job in jobs"
            :key="job.jobId"
            :id="'job-' + job.jobId"
            class="studio-job"
          >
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
                job.attempts.some(
                  ({ estimatedCny }) => typeof estimatedCny === 'number',
                )
                  ? '峰值估算 ¥' +
                    job.attempts
                      .reduce(
                        (sum, { estimatedCny }) => sum + (estimatedCny ?? 0),
                        0,
                      )
                      .toFixed(6) +
                    (job.attempts.some(
                      ({ estimatedCny }) => estimatedCny === null,
                    )
                      ? ' · 有未知费用'
                      : '')
                  : job.estimatedUsd === null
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
                <template v-if="attempt.jsonFormat">
                  {{
                    {
                      'raw-object': '原始 JSON 格式合规',
                      'fence-extracted': '原始格式含围栏 · 已提取 JSON',
                      invalid: '原始 JSON 格式无效',
                    }[attempt.jsonFormat]
                  }}
                  ·
                </template>
                {{ attempt.validation || '未进入结构校验'
                }}<template v-if="attempt.response?.httpStatus">
                  · HTTP {{ attempt.response.httpStatus }} ·
                  {{ attempt.response.finishReason }}</template
                >
                <template v-if="attempt.response?.interruption">
                  · {{ attempt.response.interruption }}</template
                >
              </p>
              <small
                >{{ attempt.elapsedMs ?? '—' }} ms · Token
                {{ attempt.usage?.input ?? '—' }} →
                {{ attempt.usage?.output ?? '—' }}
                <template v-if="attempt.usage?.cachedInput !== undefined">
                  · 缓存命中 {{ attempt.usage.cachedInput }} / 未命中
                  {{ attempt.usage.input - attempt.usage.cachedInput }}
                </template>
                <template v-else>
                  · {{ attempt.usage ? '缓存细分未知' : '用量未知' }}
                </template>
                <template v-if="attempt.usage?.reasoning !== undefined">
                  · 推理 {{ attempt.usage.reasoning }}
                </template></small
              >
              <p
                v-if="attempt.response?.firstResponseMs !== undefined"
                class="studio-hint"
              >
                首次响应 {{ attempt.response.firstResponseMs }} ms
                <span v-if="attempt.response.firstContentMs !== undefined">
                  · 首段正文 {{ attempt.response.firstContentMs }} ms</span
                >
                <span v-if="attempt.response.lastDataAt">
                  · 最后数据 {{ date(attempt.response.lastDataAt) }}</span
                >
                <span v-if="attempt.response.outputLength !== undefined">
                  · {{ attempt.response.outputLength }} 字符</span
                >
              </p>
              <p
                v-if="
                  attempt.response?.requestId || attempt.response?.responseId
                "
                class="studio-hint studio-break"
              >
                {{ attempt.response.requestId || attempt.response.responseId }}
              </p>
              <pre v-if="attempt.diagnostic">{{
                diagnosticText(attempt.diagnostic)
              }}</pre>
              <div class="studio-buttons">
                <button
                  v-if="attempt.response?.rawFile"
                  type="button"
                  @click="showRaw(job, index)"
                >
                  查看原始响应
                </button>
                <button
                  v-if="attempt.response?.rawFile && recoverableUnit(job)"
                  type="button"
                  :disabled="!canEditCheckpoint"
                  @click="recoverJob(job, index)"
                >
                  校订此原始响应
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
                    prefixHash: job.prefixHash,
                    promptBytes: job.promptBytes,
                    sources: job.references,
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
            <span
              v-if="
                busy ||
                (running && jobs.some(({ status }) => status === 'running'))
              "
              role="status"
              class="studio-live"
              >处理中</span
            >
          </div>
          <div class="studio-buttons studio-generate">
            <button
              type="button"
              class="studio-primary"
              :disabled="
                isDeepSeek && !nextUnit ? !canEditCheckpoint : !canModular
              "
              :aria-describedby="
                modularReason || (isDeepSeek && run?.assembledRevision)
                  ? 'studio-modular-reason'
                  : undefined
              "
              @click="generateNextStage"
            >
              {{
                isDeepSeek
                  ? nextUnit
                    ? (currentFailure ? '重新生成' : '生成') + nextUnit.label
                    : run?.assembledRevision
                      ? '整课已组装'
                      : '离线组装完整课件'
                  : '模块化生成'
              }}
            </button>
            <button
              v-if="!isDeepSeek"
              type="button"
              :disabled="Boolean(wholeReason)"
              :aria-describedby="
                wholeReason ? 'studio-whole-reason' : undefined
              "
              @click="execute({ kind: 'whole', settings }, '整课草稿已保存')"
            >
              整课生成
            </button>
            <button
              v-if="isDeepSeek && run"
              type="button"
              :disabled="Boolean(generationReason || draftLockReason)"
              @click="modular(undefined, 'plan')"
            >
              新任务 · 生成教学规划
            </button>
          </div>
          <div v-if="task || live" class="studio-task">
            <div class="studio-section-head">
              <strong role="status">{{
                cancelling
                  ? '正在取消'
                  : task
                    ? live
                      ? liveLabels[live.progress.phase]
                      : '等待任务'
                    : taskResult || '最近任务'
              }}</strong>
              <small>{{ live?.progress.outputLength ?? 0 }} 字符</small>
            </div>
            <p v-if="live?.unit" class="studio-hint">
              {{
                units.find(({ id }) => id === live?.unit)?.label || live.unit
              }}
              <span v-if="live.progress.firstResponseMs !== undefined">
                · 首次响应 {{ live.progress.firstResponseMs }} ms</span
              >
              <span v-if="live.progress.firstContentMs !== undefined">
                · 首段正文 {{ live.progress.firstContentMs }} ms</span
              >
              <span v-if="live.progress.lastDataAt">
                · {{ date(live.progress.lastDataAt) }}</span
              >
            </p>
            <details v-if="receivedText" class="studio-details">
              <summary>已接收正文</summary>
              <pre tabindex="0">{{ receivedText }}</pre>
            </details>
            <button
              v-if="task"
              type="button"
              :disabled="cancelling || !taskAttached"
              @click="cancelTask"
            >
              取消生成
            </button>
          </div>
          <section
            v-if="currentFailure"
            class="studio-details"
            aria-label="失败诊断"
          >
            <h3>{{ nextUnit?.label }} · 失败</h3>
            <p>
              {{
                validationLabel[currentFailure.attempt?.validation ?? ''] ??
                currentFailure.attempt?.status ??
                '任务中断'
              }}
            </p>
            <pre
              v-if="currentFailure.attempt?.diagnostic"
              class="studio-diagnostic"
              >{{ diagnosticText(currentFailure.attempt.diagnostic) }}</pre>
            <p class="studio-hint">
              可以先离线重验原文，校订有问题的字段和教学轨迹，或仅重新生成这一模块。已有模块继续保留。
            </p>
            <div
              v-if="failedModule(currentFailure.unit)"
              class="studio-buttons"
            >
              <button type="button" @click="showFailureRaw(currentFailure.job)">
                查看原始响应
              </button>
              <button
                type="button"
                :disabled="!canEditCheckpoint"
                @click="revalidate(currentFailure.unit)"
              >
                离线重验原文
              </button>
              <button
                type="button"
                :disabled="!canEditCheckpoint"
                @click="openCorrection(currentFailure.unit)"
              >
                作者校订
              </button>
            </div>
          </section>
          <p v-if="revalidation" role="status">{{ revalidation }}</p>
          <p v-if="retrieval" class="studio-hint">
            资料缓存命中 {{ retrieval.hits }} · 未命中 {{ retrieval.misses }}
            <span v-for="warning in retrieval.warnings" :key="warning">
              · {{ warning }}</span
            >
          </p>
          <p
            v-if="modularReason || (isDeepSeek && run?.assembledRevision)"
            id="studio-modular-reason"
            class="studio-hint"
          >
            {{ modularReason || '此任务已完成。可预览草稿或开启新任务。' }}
          </p>
          <p
            v-if="!isDeepSeek && wholeReason"
            id="studio-whole-reason"
            class="studio-hint"
          >
            整课生成 · {{ wholeReason }}
          </p>
          <p v-if="!isDeepSeek" class="studio-hint">
            开发测试使用 Mock 夹具，可测试整课和模块化生成。
          </p>
          <details class="studio-details" open>
            <summary>模型与生成参数</summary>
            <div class="studio-settings">
              <label
                >供应商<select v-model="settings.provider" :disabled="busy">
                  <option v-if="lessonId === testLesson" value="mock">
                    Mock Provider
                  </option>
                  <option v-else value="deepseek">DeepSeek</option>
                </select></label
              >
              <label
                >联网模式
                <select v-model="knowledge.mode" :disabled="busy || running">
                  <option value="auto">按需联网</option>
                  <option value="off">关闭联网</option>
                  <option value="refresh">强制刷新</option>
                </select>
              </label>
              <label v-if="!isDeepSeek"
                >输出 Token<input
                  v-model.number="settings.maxTokens"
                  type="number"
                  min="2000"
                  max="10000"
                  step="500"
              /></label>
              <label
                >总时限（ms）<input
                  v-model.number="settings.timeout"
                  type="number"
                  min="1000"
                  max="300000"
                  step="1000"
              /></label>
              <label
                >有限重试<input
                  v-model.number="settings.retries"
                  type="number"
                  min="0"
                  max="2"
                  :disabled="busy || running"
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
            <details class="studio-details">
              <summary>分阶段模型</summary>
              <template v-for="{ id, label } in units" :key="id">
                <fieldset
                  v-if="id !== 'assembly'"
                  class="studio-stage-settings"
                  :disabled="busy || running"
                >
                  <legend>{{ label }}</legend>
                  <label
                    >模型
                    <select v-model="stageSettings[id].model">
                      <option>deepseek-flash</option>
                      <option>deepseek-v4-pro</option>
                    </select>
                  </label>
                  <label
                    >思考
                    <select v-model="stageSettings[id].thinking">
                      <option value="none">关闭</option>
                      <option value="low">低</option>
                      <option value="high">高</option>
                      <option value="max">最大</option>
                    </select>
                  </label>
                  <label
                    >输出 Token
                    <input
                      v-model.number="stageSettings[id].maxTokens"
                      type="number"
                      min="2000"
                      max="10000"
                      step="500"
                    />
                  </label>
                </fieldset>
              </template>
            </details>
            <details class="studio-details">
              <summary>资料预算</summary>
              <div class="studio-settings">
                <label
                  >搜索次数<input
                    v-model.number="knowledge.searches"
                    type="number"
                    min="0"
                    max="2"
                    :disabled="busy || running"
                /></label>
                <label
                  >抓取次数<input
                    v-model.number="knowledge.fetches"
                    type="number"
                    min="0"
                    max="4"
                    :disabled="busy || running"
                /></label>
                <label
                  >资料条数<input
                    v-model.number="knowledge.documents"
                    type="number"
                    min="1"
                    max="4"
                    :disabled="busy || running"
                /></label>
                <label
                  >上下文（字节）<input
                    v-model.number="knowledge.contextBytes"
                    type="number"
                    min="500"
                    max="6000"
                    :disabled="busy || running"
                /></label>
              </div>
            </details>
            <p v-if="isDeepSeek" class="studio-hint">
              流式输出已开启。点击生成才会发送模型请求。
            </p>
            <button
              type="button"
              :disabled="busy || running"
              @click="saveProfile"
            >
              保存常用配置
            </button>
          </details>
        </section>

        <section class="studio-panel">
          <div class="studio-section-head">
            <h2>模块检查点</h2>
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
              matchingRuns.length > 1 ||
              (matchingRuns.length && (!run || runId))
            "
            >任务<select v-model="runId">
              <option value="">当前任务</option>
              <option
                v-for="item in matchingRuns"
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
              <div class="studio-pipeline-actions">
                <button
                  v-if="
                    run &&
                    unit.id !== 'assembly' &&
                    (isDeepSeek
                      ? !run.completed.includes(unit.id) &&
                        unit.id === nextUnit?.id
                      : unit.id === 'plan' || run.completed.includes('plan'))
                  "
                  type="button"
                  :aria-label="'重新生成' + unit.label"
                  :disabled="!canResume"
                  @click="modular(run.id, unit.id)"
                >
                  重跑
                </button>
                <button
                  v-if="
                    isDeepSeek &&
                    unit.id !== 'assembly' &&
                    failedModule(unit.id)
                  "
                  type="button"
                  :disabled="!canEditCheckpoint"
                  :aria-label="'校订' + unit.label"
                  @click="openCorrection(unit.id)"
                >
                  校订
                </button>
              </div>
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
            <span v-if="phase && !partial">{{ phaseNames[phase] }}</span>
          </div>
          <a
            v-if="lessonId === testLesson && phase === 'published'"
            href="/workspace/classroom?course=studio-test"
            >打开已发布的测试课</a
          >
          <p v-if="draft && !partial" class="studio-hint">
            {{
              protectedBlock && phase !== 'draft'
                ? draft.lesson.blocks.length
                : (draft.approvedBlocks?.length ?? 0)
            }}
            / {{ draft.lesson.blocks.length }} 个内容块已锁定
          </p>
          <template v-if="draft && !partial">
            <details
              v-if="
                draft.authoredBy ||
                draft.generation?.promptVersion ===
                  'javascript-modular-v2-stream' ||
                qualityReviews.length
              "
              class="studio-details"
            >
              <summary>结构、技术与中文审核</summary>
              <p class="studio-hint">结构校验已通过</p>
              <ul v-if="qualityReviews.length">
                <li
                  v-for="(review, index) in qualityReviews"
                  :key="review.createdAt + index"
                >
                  {{ review.category === 'technical' ? '技术' : '中文教学' }} ·
                  {{ review.outcome === 'passed' ? '通过' : '待修订' }} ·
                  {{ review.note }}
                </li>
              </ul>
              <form
                v-if="
                  atLatest && (phase === 'draft' || phase === 'pending_review')
                "
                class="studio-fields"
                @submit.prevent="
                  execute(
                    {
                      kind: 'quality-review',
                      revision: draft.revision,
                      ...qualityInput,
                    },
                    '审核记录已保存',
                  )
                "
              >
                <label
                  >审核项<select v-model="qualityInput.category">
                    <option value="technical">技术审核</option>
                    <option value="teaching">中文教学审核</option>
                  </select></label
                >
                <label
                  >结论<select v-model="qualityInput.outcome">
                    <option value="passed">通过</option>
                    <option value="changes-needed">待修订</option>
                  </select></label
                >
                <label
                  >核验依据<textarea
                    v-model.trim="qualityInput.note"
                    required
                    maxlength="2000"
                    rows="3"
                  />
                </label>
                <button type="submit" :disabled="busy || running">
                  记录审核
                </button>
              </form>
            </details>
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
            <section
              v-if="publication"
              class="studio-details"
              aria-labelledby="publication-title"
            >
              <h3 id="publication-title">正式发布</h3>
              <p>
                所选课件 v{{ draft.revision }} ·
                {{ phase ? phaseNames[phase] : '' }}
              </p>
              <p>
                {{
                  publication.active
                    ? `当前公开 v${publication.active}`
                    : '暂无 Studio 正式版本'
                }}
              </p>
              <p>
                {{
                  publication.reviewRequired
                    ? publication.reviewPassed
                      ? '技术与中文教学审核通过'
                      : '技术与中文教学审核待通过'
                    : '沿用该版本的审核记录'
                }}
              </p>
              <p>
                课件校验 ·
                {{ publication.validationError ?? '结构、评分和教学环节通过' }}
              </p>
              <p v-if="!publication.prerequisites.length">无需先修</p>
              <ul v-else aria-label="先修课节">
                <li v-for="prior in publication.prerequisites" :key="prior.id">
                  {{ prior.title }} ·
                  {{ prior.available ? '已正式开放' : '等待正式发布' }}
                </li>
              </ul>
              <p v-if="phase === 'published' && publication.dependents.length">
                归档前请先归档依赖课节：{{ publication.dependents.join('、') }}
              </p>
              <template v-if="confirmation">
                <p role="status">
                  核对 v{{ confirmation.revision }}
                  与上方先修后，确认更新学习工作区。
                </p>
                <button
                  type="button"
                  :disabled="busy || running"
                  @click="confirmRelease"
                >
                  确认{{ releaseLabels[confirmation.kind] }}
                </button>
                <button type="button" @click="confirmation = undefined">
                  取消
                </button>
              </template>
              <button
                v-else-if="
                  phase === 'reviewed' ||
                  phase === 'archived' ||
                  phase === 'published'
                "
                type="button"
                :disabled="
                  busy ||
                  running ||
                  (phase === 'published'
                    ? !!publication.dependents.length
                    : !publication.ready)
                "
                @click="
                  confirmation = {
                    kind:
                      phase === 'reviewed'
                        ? 'publish'
                        : phase === 'archived'
                          ? 'rollback'
                          : 'archive',
                    revision: draft.revision,
                    confirmedActive: publication.active,
                  }
                "
              >
                {{
                  releaseLabels[
                    phase === 'reviewed'
                      ? 'publish'
                      : phase === 'archived'
                        ? 'rollback'
                        : 'archive'
                  ]
                }}
              </button>
              <a
                v-if="phase === 'published'"
                class="button"
                :href="'/workspace/classroom#' + lessonId"
                >打开正式课堂</a
              >
            </section>
            <template v-else-if="lessonId === testLesson">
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
            <dt>已知输入 / 输出</dt>
            <dd>
              {{ totals.input.toLocaleString() }} /
              {{ totals.output.toLocaleString() }}
            </dd>
            <dt>已知缓存计量</dt>
            <dd>
              {{ totals.cached.toLocaleString() }} 命中 /
              {{ totals.missed.toLocaleString() }} 未命中
            </dd>
            <dt>缺失回执</dt>
            <dd>
              {{ totals.missingUsage }} 次用量 ·
              {{ totals.missingCache }} 次缓存细分
            </dd>
            <dt>资料检索</dt>
            <dd>
              {{ totals.retrievalCalls }} 次 · ¥{{
                totals.retrievalCny.toFixed(3)
              }}<span v-if="totals.missingRetrieval">
                · {{ totals.missingRetrieval }} 次费用未知</span
              >
            </dd>
            <dt>累计请求耗时</dt>
            <dd>{{ (totals.elapsed / 1000).toFixed(2) }} s</dd>
            <dt>已知费用估算</dt>
            <dd>
              ¥{{ totals.modelCny.toFixed(6) }} · 历史 US${{
                totals.cost.toFixed(6)
              }}
              <span v-if="totals.incomplete"> · 有未知费用</span>
            </dd>
          </dl>
        </section>
      </aside>
    </div>
  </div>
</template>
