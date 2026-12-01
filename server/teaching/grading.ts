import { z } from 'zod/mini'
import { isQuizChoice, quizIds, type QuizId } from '../../shared/learning.ts'
import { teachingId } from '../../shared/teaching/schema.ts'

const keys = z
  .record(z.enum(quizIds), teachingId)
  .check(
    z.refine((answers) =>
      quizIds.every((quiz) => isQuizChoice(quiz, answers[quiz])),
    ),
  )

// JavaScript v1 keys. Keep this module in server-only imports.
const javascriptV1Answers = keys.parse({
  'reference-understanding': 'object-a',
  'nested-output': 'two-two',
  'call-stack-output': 'seven',
  'scope-output': 'twelve',
})

export function scoreQuiz(question: QuizId, choice: string) {
  return Number(javascriptV1Answers[question] === choice)
}
