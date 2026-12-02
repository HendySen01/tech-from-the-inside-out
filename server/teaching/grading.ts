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
  'types-predict': 'string-object-true',
  'types-transfer': 'array-check',
  'types-understand': 'null-and-object',
  'types-compare': 'check-finite',
  'binding-predict': 'one-two',
  'binding-transfer': 'initialize-once',
  'primitive-predict': 'draft-saved-archived',
  'primitive-transfer': 'new-string',
  'conversion-predict': 'joined',
  'conversion-transfer': 'reject-empty',
  'identity-predict': 'two-two',
  'identity-transfer': 'different',
  'spread-predict': 'shared',
  'spread-transfer': 'own-enumerable',
  'deep-predict': 'one-two-true',
  'deep-transfer': 'copy-path',
  'cart-predict': 'two-two',
  'cart-transfer': 'validate-and-copy',
})

export function scoreQuiz(question: QuizId, choice: string) {
  return Number(javascriptV1Answers[question] === choice)
}
