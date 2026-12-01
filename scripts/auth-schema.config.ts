import { betterAuth } from 'better-auth'
import { authOptions } from '../server/auth/options.ts'

// The CLI takes the schema options without connecting to a database.
export default betterAuth({
  ...authOptions,
  baseURL: 'http://localhost',
  logger: { disabled: true },
})
