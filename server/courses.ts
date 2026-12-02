import { and, asc, desc, eq, isNotNull, isNull, or } from 'drizzle-orm'
import { coursesPayload, type CourseSummary } from '../shared/courses.ts'
import { javascript } from '../shared/javascript.ts'
import { javascriptOutlineLessons } from '../shared/javascript-outline.ts'
import { readOfficialReleases } from './course-generation/publication.ts'
import { databaseProvider, type Database } from './db/runtime.ts'
import {
  courses,
  courseVersions,
  courseModules,
  courseLessons,
} from './db/schema.ts'
import { studioDrafts, studioReleases } from './db/studio-schema.ts'

async function readCourses(db: Database) {
  const published = db
    .selectDistinctOn([courseVersions.courseId], {
      id: courseVersions.id,
      courseId: courseVersions.courseId,
      version: courseVersions.version,
    })
    .from(courseVersions)
    .leftJoin(
      studioReleases,
      eq(studioReleases.courseVersionId, courseVersions.id),
    )
    .leftJoin(
      studioDrafts,
      and(
        eq(studioDrafts.lesson, studioReleases.lesson),
        eq(studioDrafts.revision, studioReleases.revision),
      ),
    )
    .where(
      and(
        isNotNull(courseVersions.publishedAt),
        or(
          isNull(studioReleases.courseVersionId),
          eq(studioDrafts.phase, 'published'),
        ),
      ),
    )
    .orderBy(asc(courseVersions.courseId), desc(courseVersions.version))
    .as('published')

  const rows = await db
    .select({
      course: {
        slug: courses.slug,
        title: courses.title,
        description: courses.description,
      },
      version: published.version,
      module: {
        slug: courseModules.slug,
        title: courseModules.title,
        description: courseModules.description,
      },
      lesson: {
        slug: courseLessons.slug,
        title: courseLessons.title,
        description: courseLessons.description,
        durationMinutes: courseLessons.durationMinutes,
      },
    })
    .from(courses)
    .innerJoin(published, eq(published.courseId, courses.id))
    .leftJoin(courseModules, eq(courseModules.courseVersionId, published.id))
    .leftJoin(courseLessons, eq(courseLessons.moduleId, courseModules.id))
    .orderBy(
      asc(courses.slug),
      asc(courseModules.position),
      asc(courseLessons.position),
    )

  const result: CourseSummary[] = []
  for (const row of rows) {
    let course = result.at(-1)
    if (course?.slug !== row.course.slug) {
      course = { ...row.course, version: row.version, modules: [] }
      result.push(course)
    }
    if (!row.module) continue
    let module = course.modules.at(-1)
    if (module?.slug !== row.module.slug) {
      module = { ...row.module, lessons: [] }
      course.modules.push(module)
    }
    if (row.lesson) module.lessons.push(row.lesson)
  }
  const current = result.find(
    ({ slug, version }) =>
      slug === javascript.slug && version === javascript.version,
  )
  const publishedModule = current?.modules.find(
    ({ slug }) => slug === javascript.module.slug,
  )
  if (publishedModule) {
    const publishedIds = new Set(
      publishedModule.lessons.map(({ slug }) => slug),
    )
    publishedModule.title = javascript.module.title
    publishedModule.description = javascript.module.description
    publishedModule.lessons = javascript.lessons
      .filter(({ id }) => publishedIds.has(id))
      .map(({ id, title, description, durationMinutes, stage }) => ({
        slug: id,
        title,
        description,
        durationMinutes,
        stage,
      }))
    if (current) {
      const releases = await readOfficialReleases(db)
      const active = new Map(releases.map(({ lesson }) => [lesson.id, lesson]))
      publishedModule.lessons = publishedModule.lessons.filter(
        ({ slug }) => !active.has(slug),
      )
      const modules = new Map([[0, publishedModule]])
      for (const entry of javascriptOutlineLessons) {
        const lesson = active.get(entry.id)
        if (!lesson) continue
        let module = modules.get(entry.moduleIndex)
        if (!module) {
          module = {
            slug: `javascript-module-${entry.moduleIndex + 1}`,
            title: entry.module,
            description: '',
            lessons: [],
          }
          modules.set(entry.moduleIndex, module)
          current.modules.push(module)
        }
        module.lessons.push({
          slug: lesson.id,
          title: lesson.title,
          description: lesson.objectives[0],
          durationMinutes: lesson.durationMinutes ?? 15,
          stage: 'formal',
        })
      }
      const positions = new Map(
        javascriptOutlineLessons.map(({ id, number }) => [id, number]),
      )
      publishedModule.lessons.sort(
        (left, right) =>
          (left.stage === 'preview' ? 100 : 0) +
          (positions.get(left.slug) ?? 0) -
          ((right.stage === 'preview' ? 100 : 0) +
            (positions.get(right.slug) ?? 0)),
      )
    }
  }
  return coursesPayload.parse({ courses: result })
}

export function createCoursesEndpoint(env: NodeJS.ProcessEnv) {
  const database = databaseProvider(env)
  const headers = { 'Cache-Control': 'no-store' }

  return async (method: string) => {
    if (method !== 'GET') {
      return Response.json(
        { error: 'method_not_allowed' },
        { status: 405, headers: { ...headers, Allow: 'GET' } },
      )
    }
    try {
      return Response.json(await readCourses(await database()), { headers })
    } catch {
      return Response.json(
        { error: 'course_catalog_unavailable' },
        { status: 503, headers },
      )
    }
  }
}
