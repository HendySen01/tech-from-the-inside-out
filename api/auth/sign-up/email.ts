import { createAuthEndpoint } from '../../../server/auth/http.ts'

export default { fetch: createAuthEndpoint(process.env) }
