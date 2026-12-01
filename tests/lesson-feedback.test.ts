import { expect, test } from 'vitest'
import { lessonFeedback } from '../server/teaching/feedback.ts'

function url(choice: string, version = 1, question = 'nested-output') {
  return `https://class.test/api/lesson-feedback?course=javascript&version=${version}&question=${question}&choice=${choice}`
}

test('answers only the submitted choice and leaves grading keys on the server', async () => {
  const right = lessonFeedback(new Request(url('two-two')))
  expect(right.headers.get('cache-control')).toBe('no-store')
  expect(await right.json()).toEqual({ correct: true })
  expect(await lessonFeedback(new Request(url('one-two'))).json()).toEqual({
    correct: false,
  })
  expect(lessonFeedback(new Request(url('unknown'))).status).toBe(400)
  expect(lessonFeedback(new Request(url('two-two', 2))).status).toBe(404)
  expect(
    lessonFeedback(new Request(url('two-two'), { method: 'POST' })).status,
  ).toBe(405)
})

test.each([
  ['call-stack-output', 'seven', 'six'],
  ['scope-output', 'twelve', 'eight'],
  ['types-predict', 'string-object-true', 'number-null-true'],
  ['conversion-predict', 'joined', 'addition'],
  ['spread-predict', 'shared', 'new-both'],
  ['deep-transfer', 'copy-path', 'json-roundtrip'],
  ['cart-transfer', 'validate-and-copy', 'root-only'],
])(
  'grades %s against the JavaScript v1 key',
  async (question, right, wrong) => {
    expect(
      await lessonFeedback(new Request(url(right, 1, question))).json(),
    ).toEqual({ correct: true })
    expect(
      await lessonFeedback(new Request(url(wrong, 1, question))).json(),
    ).toEqual({ correct: false })
    expect(lessonFeedback(new Request(url(right, 2, question))).status).toBe(
      404,
    )
  },
)
