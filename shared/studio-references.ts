import { z } from 'zod'

export const referenceSchema = z.strictObject({
  id: z.uuid(),
  url: z.url(),
  title: z.string().max(240),
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  fetchedAt: z.iso.datetime(),
  provider: z.enum(['mock', 'deepseek']),
})
export type Reference = z.infer<typeof referenceSchema>
export type Evidence = Reference & { excerpt: string }
