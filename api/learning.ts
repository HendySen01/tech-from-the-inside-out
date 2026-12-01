import { createLearningEndpoint } from '../server/learning/http.ts'

export default { fetch: createLearningEndpoint(process.env) }
