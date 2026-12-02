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
        allowPaid: false,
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
        const [versions, jobs, runs, active] = await Promise.all([
          store.revisions(),
          store.jobs(),
          store.runs(),
          studioBusy(db),
        ])
        return json({
          draft: row?.content,
          phase: row?.phase,
          revisions: versions.map(({ revision }) => revision),
          versions,
          jobs,
          runs,
          active,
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
        const raw = await store.raw(
          id.data,
          attempt.data,
          query.has('rejection') ? 'error' : 'raw',
        )
        if (raw === undefined) return jsonError('response_not_found', 404)
        let parseError: string | undefined
        try {
          JSON.parse(raw)
        } catch (error) {
          if (error instanceof SyntaxError) parseError = error.message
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
            if ('settings' in action && action.settings.provider !== 'mock')
              throw new Error('当前工作台使用离线 Mock。')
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
            await performStudioAction('', target, action, {
              allowPaid: false,
              signal: AbortSignal.timeout(90_000),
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
