import { expect, test } from 'vitest'
import { lessonFeedback } from '../server/teaching/feedback.ts'

function url(choice: string, version = 1) {
  return `https://class.test/api/lesson-feedback?course=javascript&version=${version}&question=nested-output&choice=${choice}`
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
