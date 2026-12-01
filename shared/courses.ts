import { z } from 'zod/mini'

const slug = z.string().check(z.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))
const positiveInteger = z.int().check(z.positive())
const summary = z.object({
  slug,
  title: z.string().check(z.minLength(1)),
  description: z.string(),
})
const lesson = z.extend(summary, {
  durationMinutes: positiveInteger,
  stage: z.optional(z.enum(['formal', 'preview'])),
})
const module = z.extend(summary, { lessons: z.array(lesson) })
const course = z.extend(summary, {
  version: positiveInteger,
  modules: z.array(module),
})

export const coursesPayload = z.object({ courses: z.array(course) })
export type CourseSummary = z.infer<typeof course>
