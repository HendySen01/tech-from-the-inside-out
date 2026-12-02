import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'postgresql',
  schema: [
    './server/db/schema.ts',
    './server/db/auth-schema.ts',
    './server/db/learning-schema.ts',
    './server/db/studio-schema.ts',
  ],
  out: './drizzle',
})
