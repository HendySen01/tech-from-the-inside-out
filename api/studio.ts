import { createStudioEndpoint } from '../server/course-generation/studio-http.ts'

export default { fetch: createStudioEndpoint(process.env) }
