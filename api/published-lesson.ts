import { createPublishedLessonEndpoint } from '../server/teaching/published.ts'

export default { fetch: createPublishedLessonEndpoint(process.env) }
