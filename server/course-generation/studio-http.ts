import { z } from 'zod'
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
import { hybridModularVersion } from './modular-protocol.ts'
import { deepSeekProvider } from './provider.ts'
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
const actionSchema = z.union([studioAction, lifecycle])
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
    const mutation = route === 'action'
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
      const db = await database()
      const store = studioStore(db, target, actor, 'read')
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
        if (specified) return json({ draft: row?.content, phase: row?.phase })
        const [versions, jobs, runs, active, paidState] = await Promise.all([
          store.revisions(),
          store.jobs(),
          store.runs(),
          studioBusy(db),
          target.id === trialLesson
            ? trialState(store)
            : { trialJobs: [], trialCalls: 0 },
        ])
        return json({
          draft: row?.content,
          phase: row?.phase,
          revisions: versions.map(({ revision }) => revision),
          versions,
          jobs,
          runs,
          active,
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
            receipt.promptVersion !== hybridModularVersion ||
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
        await withStudioLock(db, async (tx) => {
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
            let paidProvider
            if (
              'settings' in action &&
              action.settings.provider === 'deepseek'
            ) {
              if (!allowPaid || target.id !== trialLesson)
                throw new Error(
                  '仅已启用真实验收的本机工作台可对第 09 课调用 DeepSeek。',
                )
              const { settings } = action
              if (
                action.kind !== 'modular' ||
                action.compact ||
                action.simulateFailure ||
                settings.output !== 'responses-json-schema' ||
                settings.retries !== 0
              )
                throw new Error(
                  '请选择独立模块、Responses Schema 和零自动重试。',
                )
              const state = await trialState(persistence)
              if (!state.nextTrialUnit || !state.trialRunId)
                throw new Error(
                  '真实验收没有可运行的阶段，请核对规划、检查点与请求额度。',
                )
              if (
                action.only !== state.nextTrialUnit ||
                action.runId !== state.trialRunId
              )
                throw new Error('请对当前验收任务按顺序运行下一阶段。')
              const provider = deepSeekProvider({
                DEEPSEEK_API_KEY: trialKey,
                DEEPSEEK_MODEL: settings.model,
                DEEPSEEK_OUTPUT_MODE: settings.output,
                DEEPSEEK_THINKING: settings.thinking,
              })
              paidProvider = {
                ...provider,
                requestOptions: { ...provider.requestOptions, trial },
              }
            }
            await performStudioAction('', target, action, {
              allowPaid: Boolean(paidProvider),
              paidProvider,
              signal: AbortSignal.timeout(paidProvider ? 125_000 : 90_000),
              persistence,
            })
          } else {
            await changeLifecycle(
              tx,
              target,
              actor,
              action.kind,
              action.revision,
            )
          }
        })
        return json({ saved: true })
      }
      return jsonError('not_found', 404)
    } catch (error) {
      if (error instanceof StudioConflict) return jsonError(error.message, 409)
      // Drizzle and provider failures may contain SQL, payloads or connection details.
      if (
        error instanceof Error &&
        error.constructor === Error &&
        !(error as NodeJS.ErrnoException).code
      )
        return jsonError(error.message.slice(0, 500), 422)
      return jsonError('studio_unavailable', 503)
    }
  }
}
