import { z } from 'zod/mini'
import { javascriptOutlineLessons } from '../javascript-outline.ts'
import { teachingLessonSchema, type TeachingCourse } from './schema.ts'

export const officialReleases = z.array(
  z.strictObject({
    version: z.int().check(z.positive()),
    lesson: teachingLessonSchema,
  }),
)
export type OfficialRelease = z.infer<typeof officialReleases>[number]

export function withOfficialReleases(
  base: TeachingCourse,
  releases: readonly OfficialRelease[],
): TeachingCourse {
  if (!releases.length) return base
  const byId = new Map(
    releases.map((release) => [release.lesson.id, release.lesson]),
  )
  const modules = new Map<number, TeachingCourse['modules'][number]>()
  const baseLessons = new Map(
    base.modules.flatMap(({ lessons }) =>
      lessons.map((lesson) => [lesson.id, lesson] as const),
    ),
  )
  const baseModule = base.modules[0]
  for (const entry of javascriptOutlineLessons) {
    const lesson =
      byId.get(entry.id) ??
      (entry.moduleIndex === 0 ? baseLessons.get(entry.id) : undefined)
    if (!lesson) continue
    const index = entry.moduleIndex
    if (!modules.has(index)) {
      modules.set(
        index,
        index === 0
          ? { ...baseModule, lessons: [] }
          : {
              id: `javascript-module-${index + 1}`,
              title: entry.module,
              introduction: {
                mark: 'JS',
                label: `JAVASCRIPT · MODULE ${index + 1}`,
                heading: entry.module,
                description: entry.module,
              },
              lessons: [],
            },
      )
    }
    modules.get(index)!.lessons.push(lesson)
  }
  const previews = [...baseLessons.values()].filter(
    ({ id }) =>
      !byId.has(id) &&
      javascriptOutlineLessons.some(
        (entry) => entry.id === id && entry.moduleIndex !== 0,
      ),
  )
  if (previews.length)
    modules.set(javascriptOutlineLessons.length, {
      ...baseModule,
      id: 'javascript-previews',
      title: 'JavaScript · 预习',
      lessons: previews,
    })
  return { ...base, modules: [...modules.values()] }
}
