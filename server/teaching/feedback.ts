import { z } from 'zod/mini'
import {
  courseQuery,
  isQuizChoice,
  learningCourse,
  quizIds,
} from '../../shared/learning.ts'
import { teachingId } from '../../shared/teaching/schema.ts'
import { scoreQuiz } from './grading.ts'

const input = z.extend(courseQuery, {
  question: teachingId,
  choice: teachingId,
})
const headers = { 'Cache-Control': 'no-store' }

export function lessonFeedback(request: Request) {
  if (request.method !== 'GET') {
    return Response.json(
      { error: 'method_not_allowed' },
      { status: 405, headers: { ...headers, Allow: 'GET' } },
    )
  }
  const query = new URL(request.url).searchParams
  const result = input.safeParse({
    course: query.get('course'),
    version: Number(query.get('version')),
    question: query.get('question'),
    choice: query.get('choice'),
  })
  if (!result.success)
    return Response.json(
      { error: 'invalid_feedback_request' },
      { status: 400, headers },
    )
  const { course, version, question, choice } = result.data
  const quiz = quizIds.find((id) => id === question)
  if (
    course !== learningCourse.course ||
    version !== learningCourse.version ||
    !quiz
  ) {
    return Response.json(
      { error: 'question_not_found' },
      { status: 404, headers },
    )
  }
  if (!isQuizChoice(quiz, choice)) {
    return Response.json({ error: 'invalid_choice' }, { status: 400, headers })
  }
  return Response.json({ correct: scoreQuiz(quiz, choice) === 1 }, { headers })
}
