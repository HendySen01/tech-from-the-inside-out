import { createHmac } from 'node:crypto'
import { javascriptSourceLimit } from '../../shared/javascript-limits.ts'
import { courseQuery, learningWrite } from '../../shared/learning.ts'
import {
  jsonError,
  mutationRequestError,
  privateHeaders,
} from '../auth/request.ts'
import { authProvider } from '../auth/runtime.ts'
import { transactionDatabaseProvider } from '../db/transactional.ts'
import { readAuthEnv } from '../env.ts'
import {
  importLearning,
  MissingCurriculum,
  readLearning,
  ReusedOperation,
  RevisionConflict,
  writeLearning,
} from './store.ts'

// JSON escape sequences can take six bytes per source code unit.
const maxBody = javascriptSourceLimit * 6 + 4 * 1024
class BodyTooLarge extends Error {}

async function readBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader()
  if (!reader) throw new SyntaxError('Missing request body.')
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return JSON.parse(text + decoder.decode())
      bytes += value.byteLength
      if (bytes > maxBody) {
        await reader.cancel().catch(() => undefined)
        throw new BodyTooLarge()
      }
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
}

export function createLearningEndpoint(
  env: NodeJS.ProcessEnv,
  database = transactionDatabaseProvider(env),
) {
  const auth = authProvider(env, database)
  return async (request: Request) => {
    if (request.method !== 'GET' && request.method !== 'POST') {
      return jsonError('method_not_allowed', 405, { Allow: 'GET, POST' })
    }
    try {
      const { BETTER_AUTH_URL, BETTER_AUTH_SECRET } = readAuthEnv(env)
      const session = await (
        await auth()
      ).api.getSession({ headers: request.headers })
      if (!session) return jsonError('authentication_required', 401)
      const owner = session.user.id
      const scope = createHmac('sha256', BETTER_AUTH_SECRET)
        .update('learning:' + owner)
        .digest('base64url')

      if (request.method === 'GET') {
        const query = new URL(request.url).searchParams
        const course = courseQuery.safeParse({
          course: query.get('course'),
          version: Number(query.get('version')),
        })
        if (!course.success) return jsonError('invalid_learning_query', 400)
        const snapshot = await readLearning(
          await database(),
          owner,
          course.data,
        )
        return Response.json(
          { owner, scope, ...snapshot },
          { headers: privateHeaders },
        )
      }

      const unsafe = mutationRequestError(request, BETTER_AUTH_URL)
      if (unsafe) return unsafe
      // An old tab cannot send its queued data using a newly signed-in account's cookie.
      if (request.headers.get('x-learning-scope') !== scope)
        return jsonError('workspace_changed', 403)
      let body: unknown
      try {
        body = await readBody(request)
      } catch (error) {
        return error instanceof BodyTooLarge
          ? jsonError('learning_body_too_large', 413)
          : jsonError('invalid_learning_body', 400)
      }
      const parsed = learningWrite.safeParse(body)
      if (!parsed.success) return jsonError('invalid_learning_body', 400)
      const data = parsed.data
      const db = await database()
      const result =
        data.action === 'save'
          ? await writeLearning(db, owner, data, data.operation)
          : { imported: await importLearning(db, owner, data, data.changes) }
      return Response.json(result, { headers: privateHeaders })
    } catch (error) {
      if (error instanceof MissingCurriculum)
        return jsonError('course_version_not_found', 404)
      if (error instanceof ReusedOperation)
        return jsonError('operation_id_reused', 409)
      if (error instanceof RevisionConflict) {
        return Response.json(
          { error: 'revision_conflict', current: error.current },
          { status: 409, headers: privateHeaders },
        )
      }
      return jsonError('learning_unavailable', 503)
    }
  }
}
