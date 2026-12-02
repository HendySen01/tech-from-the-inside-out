import { jsonError, privateHeaders } from '../auth/request.ts'
import {
  readOfficialLesson,
  readOfficialReleases,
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
    const course = query.get('course')
    if (course !== studioTestCourse && course !== 'javascript')
      return jsonError('lesson_not_found', 404)
    try {
      const json = (data: unknown) =>
        Response.json(data, { headers: privateHeaders })
      const db = await database()
      const id = query.get('lesson')
      if (course === 'javascript' && !id && !feedback)
        return json(await readOfficialReleases(db))
      const revision = Number(query.get('version'))
      if (feedback && (!Number.isSafeInteger(revision) || revision < 1))
        return jsonError('question_not_found', 404)
      const published =
        course === studioTestCourse
          ? await readPublishedLesson(db)
          : id
            ? await readOfficialLesson(db, id, feedback ? revision : undefined)
            : undefined
      if (!published) return jsonError('lesson_not_found', 404)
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

export function usesPublishedFeedback(request: Request) {
  const query = new URL(request.url).searchParams
  return (
    query.get('course') === studioTestCourse ||
    (query.get('course') === 'javascript' && query.has('lesson'))
  )
}
