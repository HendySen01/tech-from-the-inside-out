import { lessonFeedback } from '../server/teaching/feedback.ts'
import { createPublishedLessonEndpoint } from '../server/teaching/published.ts'

const published = createPublishedLessonEndpoint(process.env)
export default {
  fetch(request: Request) {
    return new URL(request.url).searchParams.get('course') === 'studio-test'
      ? published(request, true)
      : lessonFeedback(request)
  },
}
