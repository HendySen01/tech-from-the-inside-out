import { lessonFeedback } from '../server/teaching/feedback.ts'
import {
  createPublishedLessonEndpoint,
  usesPublishedFeedback,
} from '../server/teaching/published.ts'

const published = createPublishedLessonEndpoint(process.env)
export default {
  fetch(request: Request) {
    return usesPublishedFeedback(request)
      ? published(request, true)
      : lessonFeedback(request)
  },
}
