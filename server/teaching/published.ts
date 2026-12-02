import { jsonError, privateHeaders } from '../auth/request.ts'
import {
  readPublishedLesson,
  studioTestCourse,
} from '../course-generation/publication.ts'
import { transactionDatabaseProvider } from '../db/transactional.ts'

export function createPublishedLessonEndpoint(
  env: NodeJS.ProcessEnv,
  database = transactionDatabaseProvider(env),
) {
  return async (request: Request, feedback = false) => {
    if (request.method !== 'GET')
      return jsonError('method_not_allowed', 405, { Allow: 'GET' })
    const query = new URL(request.url).searchParams
    if (query.get('course') !== studioTestCourse)
      return jsonError('lesson_not_found', 404)
    try {
      const published = await readPublishedLesson(await database())
      if (!published) return jsonError('lesson_not_found', 404)
      const json = (data: unknown) =>
        Response.json(data, { headers: privateHeaders })
      if (!feedback)
        return json({ version: published.version, lesson: published.lesson })
      const question = query.get('question')
      const choice = query.get('choice')
      const block = published.lesson.blocks.find(
        (item) =>
          (item.type === 'quiz' || item.type === 'prediction') &&
          item.questionId === question &&
          item.options.some(({ id }) => id === choice),
      )
      if (
        String(published.version) !== query.get('version') ||
        !block ||
        !question
      )
        return jsonError('question_not_found', 404)
      return json({ correct: published.grading[question] === choice })
    } catch {
      return jsonError('course_unavailable', 503)
    }
  }
}
