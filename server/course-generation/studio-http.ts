import { z } from 'zod'
import { and, desc, eq } from 'drizzle-orm'
import { authProvider } from '../auth/runtime.ts'
import { canAuthor } from '../auth/roles.ts'
import {
  jsonError,
  mutationRequestError,
  privateHeaders,
} from '../auth/request.ts'
import { lessonFeedback } from '../teaching/feedback.ts'
import { transactionDatabaseProvider } from '../db/transactional.ts'
import { readAuthEnv } from '../env.ts'
import { generationCatalog, selectLesson, studioTestLesson } from './catalog.ts'
import { performStudioAction, studioAction } from './studio-actions.ts'
import { changeLifecycle } from './publication.ts'
import {
  hybridModularVersion,
  streamingModularVersion,
} from './modular-protocol.ts'
import { deepSeekProvider } from './provider.ts'
import { deepSeekKnowledge } from './knowledge-provider.ts'
import { knowledgeAction, knowledgeLibrary } from './knowledge-library.ts'
import { mockKnowledge } from './knowledge-mock.ts'
import { studioStream, type StudioUpdate } from './studio-stream.ts'
import { studioQualityReviews } from '../db/studio-schema.ts'
import { requireUnprotected } from './protocol.ts'
import {
  studioBusy,
  StudioConflict,
  studioStore,
  withStudioLock,
} from './studio-store.ts'

const lifecycle = z.strictObject({
  kind: z.enum([
    'submit',
    'approve',
    'reopen',
    'fork',
    'publish',
    'archive',
    'rollback',
  ]),
  revision: z.number().int().min(1).max(99999),
})
const revisionSchema = z.coerce.number().int().min(1).max(99999)
const qualityReview = z.strictObject({
  kind: z.literal('quality-review'),
  revision: revisionSchema,
  category: z.enum(['technical', 'teaching']),
  outcome: z.enum(['passed', 'changes-needed']),
  note: z.string().trim().min(1).max(2000),
})
const actionSchema = z.union([
  studioAction,
  lifecycle,
  knowledgeAction,
  qualityReview,
])
const priorTrial = 'phase-04b2r'
const trial = 'phase-04b2r-hybrid'
const trialLesson = 'lesson-09'
const trialLimit = 4
const remainingUnits = ['body', 'lab', 'assessment'] as const

async function trialState(store: ReturnType<typeof studioStore>) {
  const [prior, trialJobs] = await Promise.all([
    store.trialJobs(priorTrial),
    store.trialJobs(trial),
  ])
  const plan = prior.find(
    ({ unit, status }) => unit === 'plan' && status === 'succeeded',
  )
  const runId = plan?.runId
  const checkpoint = runId ? await store.loadCheckpoint(runId) : undefined
  const trialCalls = trialJobs.reduce((total, job) => total + job.calls, 0)
  const valid =
    checkpoint?.planRevision &&
    checkpoint.parts.plan &&
    checkpoint.receipts.plan?.jobId === plan?.jobId &&
    remainingUnits.every((unit) => {
      const receipt = checkpoint.receipts[unit]
      const correction = checkpoint.unitCorrections?.[unit]
      return (
        !checkpoint.parts[unit] ||
        trialJobs.some(
          (job) =>
            job.unit === unit &&
            job.runId === runId &&
            job.jobId === receipt?.jobId &&
            (job.attempts.at(-1)?.status === 'succeeded' ||
              correction?.sourceJob === job.jobId),
        )
      )
    })
  const nextTrialUnit =
    valid && trialCalls < trialLimit
      ? remainingUnits.find((unit) => !checkpoint.parts[unit])
      : undefined
  return { trialJobs, trialCalls, trialRunId: runId, nextTrialUnit }
}

function json(data: unknown) {
  return Response.json(data, { headers: privateHeaders })
}

async function readBody(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) return
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > 100_000) {
      await reader.cancel()
      return
    }
    text += decoder.decode(value, { stream: true })
  }
  try {
    return JSON.parse(text + decoder.decode()) as unknown
  } catch {
    return
  }
}

export function createStudioEndpoint(
  env: NodeJS.ProcessEnv,
  database = transactionDatabaseProvider(env),
  authorize?: (headers: Headers) => Promise<string | null | false>,
  trialKey?: string,
) {
  const activeTasks = new Map<string, AbortController>()
  const auth = authProvider(env, database)
  const getAuthor =
    authorize ??
    (async (headers: Headers) => {
      const session = await (await auth()).api.getSession({ headers })
      if (!session) return null
      return (await canAuthor(await database(), session.user.id))
        ? session.user.id
        : false
    })
  return async (request: Request) => {
    const url = new URL(request.url)
    const allowPaid = Boolean(
      trialKey && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
    )
    const route = url.searchParams.get('view')
    const mutation = route === 'action' || route === 'cancel'
    const method = mutation ? 'POST' : 'GET'
    if (request.method !== method)
      return jsonError('method_not_allowed', 405, { Allow: method })
    let actor: string
    try {
      const identity = await getAuthor(request.headers)
      if (identity === null) return jsonError('authentication_required', 401)
      if (identity === false) return jsonError('author_required', 403)
      actor = identity
      if (mutation) {
        const error = mutationRequestError(
          request,
          readAuthEnv(env).BETTER_AUTH_URL,
        )
        if (error) return error
      }
    } catch {
      return jsonError('studio_unavailable', 503)
    }

    if (route === 'catalog') {
      return json({
        lessons: [...generationCatalog, studioTestLesson].map(
          ({ id, number, title, module, status }) => ({
            id,
            number,
            title,
            module,
            status,
          }),
        ),
        allowPaid,
        testLesson: studioTestLesson.id,
      })
    }
    const query = url.searchParams
    let target
    try {
      target = selectLesson('javascript', query.get('lesson') ?? '')
    } catch {
      return jsonError('lesson_not_found', 404)
    }
    try {
      const taskId = z.uuid().safeParse(query.get('task'))
      const taskKey = taskId.success
        ? JSON.stringify([actor, target.id, taskId.data])
        : undefined
      if (route === 'cancel') {
        const controller = taskKey && activeTasks.get(taskKey)
        if (!controller) return jsonError('task_not_active', 404)
        controller.abort()
        return json({ cancelled: true })
      }
      const db = await database()
      const store = studioStore(db, target, actor, 'read')
      const library = knowledgeLibrary(db, target, actor)
      const quality = async (revision: number) =>
        db
          .select({
            category: studioQualityReviews.category,
            outcome: studioQualityReviews.outcome,
            note: studioQualityReviews.note,
            createdAt: studioQualityReviews.createdAt,
          })
          .from(studioQualityReviews)
          .where(
            and(
              eq(studioQualityReviews.lesson, target.id),
              eq(studioQualityReviews.revision, revision),
            ),
          )
          .orderBy(desc(studioQualityReviews.createdAt))
          .limit(100)
      if (route === 'sources') return json(await library.view())
      if (route === 'state' || route === 'feedback') {
        const specified = query.has('revision')
        const version = revisionSchema.safeParse(query.get('revision'))
        if (specified && !version.success)
          return jsonError('invalid_revision', 400)
        const row = await store.read(version.data)
        if (specified && !row) return jsonError('revision_not_found', 404)
        if (route === 'feedback') {
          if (!specified) return jsonError('invalid_revision', 400)
          if (query.get('course') === 'javascript')
            return lessonFeedback(request)
          const question = query.get('question')
          const choice = query.get('choice')
          const block = row?.content.lesson.blocks.find(
            (item) =>
              (item.type === 'quiz' || item.type === 'prediction') &&
              item.questionId === question &&
              item.options.some(({ id }) => id === choice),
          )
          if (block && question)
            return json({ correct: row?.content.grading[question] === choice })
          return jsonError('question_not_found', 404)
        }
        const qualityReviews = row ? await quality(row.revision) : []
        if (specified)
          return json({
            draft: row?.content,
            phase: row?.phase,
            qualityReviews,
          })
        const [versions, jobs, runs, active, paidState, modelTotals] =
          await Promise.all([
            store.revisions(),
            store.jobs(),
            store.runs(),
            studioBusy(db),
            target.id === trialLesson
              ? trialState(store)
              : { trialJobs: [], trialCalls: 0 },
            store.usageTotals(),
          ])
        return json({
          draft: row?.content,
          qualityReviews,
          phase: row?.phase,
          revisions: versions.map(({ revision }) => revision),
          versions,
          jobs,
          runs,
          active,
          modelTotals,
          ...paidState,
        })
      }
      if (route === 'raw') {
        const id = z.uuid().safeParse(query.get('job'))
        const attempt = z.coerce
          .number()
          .int()
          .min(0)
          .max(10)
          .safeParse(query.get('attempt'))
        if (!id.success || !attempt.success)
          return jsonError('invalid_response', 400)
        const response = await store.raw(
          id.data,
          attempt.data,
          query.has('envelope')
            ? 'envelope'
            : query.has('rejection')
              ? 'error'
              : 'raw',
        )
        if (!response) return jsonError('response_not_found', 404)
        const { raw, receipt } = response
        let parseError: string | undefined
        if (!query.has('envelope') && !query.has('rejection')) {
          if (
            ![hybridModularVersion, streamingModularVersion].includes(
              receipt.promptVersion ?? '',
            ) ||
            receipt.unit !== 'body'
          ) {
            try {
              JSON.parse(raw)
            } catch (error) {
              if (error instanceof SyntaxError) parseError = error.message
            }
          }
        }
        return json({ raw, parseError })
      }
      if (mutation) {
        const parsed = actionSchema.safeParse(await readBody(request))
        if (!parsed.success) return jsonError('操作格式无效或请求过大。', 422)
        const action = parsed.data
        const providerEnv = { DEEPSEEK_API_KEY: trialKey }
        const run = (
          signal: AbortSignal,
          send?: (update: StudioUpdate) => void,
        ) =>
          withStudioLock(db, async (tx) => {
            signal.throwIfAborted()
            if (
              action.kind === 'source-add' ||
              action.kind === 'source-review' ||
              action.kind === 'source-select' ||
              action.kind === 'source-refresh' ||
              action.kind === 'source-search'
            )
              return library.act(
                action,
                allowPaid && target.id === 'lesson-10'
                  ? deepSeekKnowledge(providerEnv)
                  : mockKnowledge(target),
                signal,
              )
            if (action.kind === 'quality-review') {
              const draft = await store.read(action.revision)
              if (
                !draft ||
                (draft.phase !== 'draft' && draft.phase !== 'pending_review')
              )
                throw new Error('请选择可编辑或待审核的版本。')
              await tx.insert(studioQualityReviews).values({
                lesson: target.id,
                revision: action.revision,
                category: action.category,
                outcome: action.outcome,
                note: action.note,
                actor,
              })
              return
            }
            if (
              'settings' in action ||
              action.kind === 'edit' ||
              action.kind === 'review'
            ) {
              const persistence = studioStore(
                db,
                target,
                actor,
                action.kind,
                'blockId' in action ? action.blockId : undefined,
              )
              const latest = await persistence.read()
              if (latest && latest.phase !== 'draft')
                throw new Error('当前版本已锁定，请创建可编辑草稿。')
              if (action.kind === 'review' && !action.blockId)
                throw new Error('请先提交教学审核。')
              if (
                action.kind === 'modular' &&
                action.runId &&
                action.settings.provider === 'mock' &&
                (await persistence.trialJobs(priorTrial)).some(
                  ({ runId }) => runId === action.runId,
                )
              )
                throw new Error('真实验收检查点仅接受 DeepSeek 的下一阶段。')
              const v2 = action.kind === 'modular' && action.settings.knowledge
              if (v2 && action.kind === 'modular') {
                requireUnprotected(latest?.content)
                if (action.runId) {
                  const checkpoint = await persistence.loadCheckpoint(
                    action.runId,
                  )
                  if (!checkpoint) throw new Error('找不到当前课节的检查点。')
                  const currentRevision = latest?.revision ?? 0
                  if (
                    checkpoint.baseRevision !== currentRevision &&
                    !(
                      latest?.content.modularRun === checkpoint.id &&
                      checkpoint.baseRevision === currentRevision - 1
                    )
                  )
                    throw new Error('检查点与当前草稿版本不一致。')
                  if (
                    action.only &&
                    action.only !== 'plan' &&
                    !checkpoint.parts.plan
                  )
                    throw new Error('请先生成教学规划。')
                  if (
                    action.only === 'plan' &&
                    (checkpoint.parts.body ||
                      checkpoint.parts.lab ||
                      checkpoint.parts.assessment)
                  )
                    throw new Error(
                      '已有通过校验的后续模块。请新建任务以采用不同规划。',
                    )
                } else if (action.only && action.only !== 'plan')
                  throw new Error('请先生成教学规划。')
              }
              const taskSignal =
                'settings' in action
                  ? AbortSignal.any([
                      signal,
                      AbortSignal.timeout(action.settings.timeout),
                    ])
                  : signal
              let stageProvider
              if (
                'settings' in action &&
                action.settings.provider === 'deepseek'
              ) {
                if (!allowPaid || target.id !== 'lesson-10')
                  throw new Error(
                    '仅经另行启用的本机工作台可对第 10 课调用 DeepSeek。',
                  )
                const { settings } = action
                if (
                  action.kind !== 'modular' ||
                  !send ||
                  !action.only ||
                  !v2 ||
                  action.compact ||
                  action.simulateFailure ||
                  settings.output !== 'responses-json-schema' ||
                  settings.retries !== 0
                )
                  throw new Error(
                    '请选择单一模块、Responses SSE 和零自动重试。',
                  )
                stageProvider = (
                  unit: import('./modular-protocol.ts').ModelUnit,
                ) => {
                  const config =
                    unit === 'body-and-lab'
                      ? settings
                      : (settings.stages?.[unit] ?? settings)
                  return deepSeekProvider(
                    {
                      ...providerEnv,
                      DEEPSEEK_MODEL: config.model,
                      DEEPSEEK_OUTPUT_MODE: settings.output,
                      DEEPSEEK_THINKING: config.thinking,
                    },
                    fetch,
                    { connectMs: 25_000, idleMs: 45_000 },
                  )
                }
              }
              const retrieval = v2
                ? await library.prepare(
                    v2,
                    stageProvider
                      ? deepSeekKnowledge(providerEnv)
                      : mockKnowledge(target),
                    taskSignal,
                  )
                : undefined
              if (retrieval) {
                const { hits, misses, warnings } = retrieval
                send?.({ type: 'retrieval', hits, misses, warnings })
              }
              await performStudioAction('', target, action, {
                allowPaid: Boolean(stageProvider),
                stageProvider,
                evidence: retrieval?.evidence,
                signal: taskSignal,
                onProgress: (unit, progress) =>
                  send?.({ type: 'progress', unit, progress }),
                persistence,
              })
            } else {
              if (action.kind === 'approve') {
                const row = await store.read(action.revision)
                if (
                  row?.content.generation.promptVersion ===
                  streamingModularVersion
                ) {
                  const results = await quality(action.revision)
                  if (
                    !(['technical', 'teaching'] as const).every(
                      (category) =>
                        results.find((result) => result.category === category)
                          ?.outcome === 'passed',
                    )
                  )
                    throw new Error('请先分别通过技术审核和中文教学审核。')
                }
              }
              await changeLifecycle(
                tx,
                target,
                actor,
                action.kind,
                action.revision,
              )
            }
          })
        if (taskKey && 'settings' in action) {
          if (activeTasks.has(taskKey))
            return jsonError('task_already_active', 409)
          const controller = new AbortController()
          activeTasks.set(taskKey, controller)
          return studioStream(request, controller, async (send, signal) => {
            try {
              await run(signal, send)
              send({ type: 'saved' })
            } catch (error) {
              send({ type: 'error', error: studioError(error).message })
            } finally {
              activeTasks.delete(taskKey)
            }
          })
        }
        if (query.has('task')) return jsonError('invalid_task', 422)
        const result = await run(request.signal)
        return json({ saved: true, result })
      }
      return jsonError('not_found', 404)
    } catch (error) {
      const { message, status } = studioError(error)
      return jsonError(message, status)
    }
  }
}

function studioError(error: unknown) {
  if (error instanceof StudioConflict)
    return { message: error.message, status: 409 }
  if (
    error instanceof DOMException &&
    ['AbortError', 'TimeoutError'].includes(error.name)
  )
    return {
      message:
        error.name === 'TimeoutError' ? '任务达到总时限。' : '任务已取消。',
      status: 422,
    }
  // Drizzle and provider failures may contain SQL or connection details.
  if (
    error instanceof Error &&
    error.constructor === Error &&
    !(error as NodeJS.ErrnoException).code
  )
    return { message: error.message.slice(0, 500), status: 422 }
  return { message: 'studio_unavailable', status: 503 }
}
