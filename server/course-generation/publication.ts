import { and, desc, eq, isNotNull, ne, or, sql } from 'drizzle-orm'
import {
  formalLessons,
  javascript,
  javascriptStorageOrder,
} from '../../shared/javascript.ts'
import {
  withOfficialReleases,
  type OfficialRelease,
} from '../../shared/teaching/releases.ts'
import { validateCourse } from '../../shared/teaching/schema.ts'
import { javascriptContent } from '../../src/teaching/content/javascript.ts'
import {
  courseLessons,
  courseModules,
  courses,
  courseVersions,
} from '../db/schema.ts'
import {
  studioDrafts,
  studioEvents,
  studioReleases,
  studioQualityReviews,
} from '../db/studio-schema.ts'
import type {
  DatabaseTransaction,
  TransactionalDatabase,
} from '../db/transactional.ts'
import {
  generationCatalog,
  studioTestLesson,
  type GenerationLesson,
} from './catalog.ts'
import { streamingModularVersion } from './modular-protocol.ts'
import { draftSchema, validateGenerated } from './protocol.ts'
import { studioStore, type Phase } from './studio-store.ts'

export const studioTestCourse = 'studio-test'
export type LifecycleAction =
  'submit' | 'approve' | 'reopen' | 'fork' | 'publish' | 'archive' | 'rollback'

type Reader = TransactionalDatabase | DatabaseTransaction
type DraftRow = typeof studioDrafts.$inferSelect

export async function readOfficialReleases(
  db: Pick<Reader, 'select'>,
): Promise<OfficialRelease[]> {
  return db
    .select({
      version: studioDrafts.revision,
      lesson: sql<OfficialRelease['lesson']>`${studioDrafts.content}->'lesson'`,
    })
    .from(studioDrafts)
    .where(
      and(
        eq(studioDrafts.phase, 'published'),
        ne(studioDrafts.lesson, studioTestLesson.id),
      ),
    )
}

export async function readOfficialLesson(
  db: Reader,
  lessonId: string,
  revision?: number,
) {
  if (!generationCatalog.some(({ id }) => id === lessonId)) return
  const [row] = await db
    .select({
      version: studioDrafts.revision,
      lesson: sql<OfficialRelease['lesson']>`${studioDrafts.content}->'lesson'`,
      grading: sql<Record<string, string>>`${studioDrafts.content}->'grading'`,
    })
    .from(studioDrafts)
    .where(
      and(
        eq(studioDrafts.lesson, lessonId),
        revision === undefined
          ? eq(studioDrafts.phase, 'published')
          : and(
              eq(studioDrafts.revision, revision),
              or(
                eq(studioDrafts.phase, 'published'),
                eq(studioDrafts.phase, 'archived'),
              ),
            ),
      ),
    )
  return row
}

export async function publicationStatus(
  db: Reader,
  target: GenerationLesson,
  row: DraftRow,
) {
  if (target.id === studioTestLesson.id) return
  const releases = await readOfficialReleases(db)
  const available = new Set<string>([
    ...formalLessons.map(({ id }) => id),
    ...releases.map(({ lesson }) => lesson.id),
  ])
  const active =
    releases.find(({ lesson }) => lesson.id === target.id)?.version ?? null
  const prerequisites = target.prerequisites.map((id) => ({
    id,
    title: generationCatalog.find((item) => item.id === id)?.title ?? id,
    available: available.has(id),
  }))
  const reviewRequired =
    Boolean(row.content.authoredBy) ||
    row.content.generation?.promptVersion === streamingModularVersion
  const reviews = reviewRequired
    ? await db
        .select({
          category: studioQualityReviews.category,
          outcome: studioQualityReviews.outcome,
        })
        .from(studioQualityReviews)
        .where(
          and(
            eq(studioQualityReviews.lesson, target.id),
            eq(studioQualityReviews.revision, row.revision),
          ),
        )
        .orderBy(
          desc(studioQualityReviews.createdAt),
          desc(studioQualityReviews.id),
        )
    : []
  const reviewPassed =
    !reviewRequired ||
    (['technical', 'teaching'] as const).every(
      (category) =>
        reviews.find((review) => review.category === category)?.outcome ===
        'passed',
    )
  let validationError: string | undefined
  try {
    const draft = draftSchema.parse(row.content)
    validateGenerated(draft, target, row.revision)
    if (prerequisites.every(({ available }) => available)) {
      const result = validateCourse(
        withOfficialReleases(javascriptContent, [
          ...releases.filter(({ lesson }) => lesson.id !== target.id),
          { version: row.revision, lesson: draft.lesson },
        ]),
      )
      if (!result.ok) validationError = result.message
    }
  } catch (error) {
    validationError = error instanceof Error ? error.message : '结构校验失败。'
  }
  const dependents = formalLessons.some(({ id }) => id === target.id)
    ? []
    : releases
        .filter(({ lesson }) => lesson.prerequisites.includes(target.id))
        .map(({ lesson }) => lesson.title)
  return {
    active,
    prerequisites,
    reviewRequired,
    reviewPassed,
    validationError,
    dependents,
    ready:
      ['reviewed', 'archived'].includes(row.phase) &&
      reviewPassed &&
      !validationError &&
      prerequisites.every(({ available }) => available),
  }
}

async function ensureLearningIdentity(
  tx: DatabaseTransaction,
  target: GenerationLesson,
  row: DraftRow,
) {
  const [module] = await tx
    .select({ id: courseModules.id })
    .from(courseModules)
    .innerJoin(
      courseVersions,
      eq(courseVersions.id, courseModules.courseVersionId),
    )
    .innerJoin(courses, eq(courses.id, courseVersions.courseId))
    .where(
      and(
        eq(courses.slug, javascript.slug),
        eq(courseVersions.version, javascript.version),
        isNotNull(courseVersions.publishedAt),
        eq(courseModules.slug, javascript.module.slug),
      ),
    )
  if (!module) throw new Error('JavaScript 学习课程尚未初始化。')
  await tx
    .insert(courseLessons)
    .values({
      moduleId: module.id,
      slug: target.id,
      title: target.title,
      description: target.objective,
      position: javascriptStorageOrder.length + Number(target.number),
      durationMinutes: row.content.lesson.durationMinutes ?? 15,
    })
    .onConflictDoNothing({
      target: [courseLessons.moduleId, courseLessons.slug],
    })
}

export async function changeLifecycle(
  tx: DatabaseTransaction,
  target: GenerationLesson,
  actor: string,
  action: LifecycleAction,
  revision: number,
  confirmedActive?: number | null,
) {
  const lesson = target.id
  const store = studioStore(tx, target, actor, action)
  const current = await store.read(revision)
  if (!current) throw new Error('找不到指定版本。')
  const hasPhase = (phase: Phase) => current.phase === phase
  const setPhase = async (version: number, phase: Phase, event = action) => {
    await tx
      .update(studioDrafts)
      .set({ phase })
      .where(
        and(
          eq(studioDrafts.lesson, lesson),
          eq(studioDrafts.revision, version),
        ),
      )
    await tx
      .insert(studioEvents)
      .values({ lesson, revision: version, action: event, actor })
  }

  if (action === 'fork') {
    const latest = await store.read()
    if (!latest || hasPhase('draft') || hasPhase('pending_review'))
      throw new Error('请从已审核、已发布或已归档的版本创建草稿。')
    if (latest.phase === 'draft' || latest.phase === 'pending_review')
      throw new Error('已有草稿或待审核版本。')
    await store.writeDraft(tx, {
      ...current.content,
      revision: latest.revision + 1,
      createdAt: new Date().toISOString(),
      review: 'pending',
      approvedBlocks: undefined,
    })
    return
  }
  if (action === 'submit' || action === 'reopen' || action === 'approve') {
    const latest = await store.read()
    const from = action === 'submit' ? 'draft' : 'pending_review'
    const next =
      action === 'submit'
        ? 'pending_review'
        : action === 'reopen'
          ? 'draft'
          : 'reviewed'
    if (!hasPhase(from) || revision !== latest?.revision)
      throw new Error('请刷新并从对应状态的最新版本继续。')
    await setPhase(revision, next)
    return
  }

  const formal = lesson !== studioTestLesson.id
  if (formal) {
    const status = (await publicationStatus(tx, target, current))!
    if (confirmedActive !== status.active)
      throw new Error('请刷新并确认当前公开版本后再操作。')
    if (action === 'archive' && status.dependents.length)
      throw new Error('请先归档依赖本课的公开课节。')
    if (action !== 'archive' && !status.ready)
      throw new Error(status.validationError ?? '请先通过审核并发布所需先修。')
  }
  if (action === 'archive') {
    if (!hasPhase('published')) throw new Error('只有当前发布版本可归档。')
    await setPhase(revision, 'archived')
    return
  }
  if (action === 'publish' ? !hasPhase('reviewed') : !hasPhase('archived'))
    throw new Error('发布需要已审核版本，回滚需要已归档版本。')

  if (formal) await ensureLearningIdentity(tx, target, current)
  else if (action === 'publish') {
    await tx
      .insert(courses)
      .values({
        slug: studioTestCourse,
        title: target.module,
        description: '用于验证结构化课件的审核与发布流程。',
      })
      .onConflictDoNothing({ target: courses.slug })
    const [course] = await tx
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.slug, studioTestCourse))
    const [version] = await tx
      .insert(courseVersions)
      .values({
        courseId: course.id,
        version: revision,
        publishedAt: new Date(),
      })
      .returning({ id: courseVersions.id })
    const [module] = await tx
      .insert(courseModules)
      .values({
        courseVersionId: version.id,
        slug: studioTestCourse,
        title: target.module,
        description: 'Mock 课程',
        position: 0,
      })
      .returning({ id: courseModules.id })
    const content = current.content.lesson
    await tx.insert(courseLessons).values({
      moduleId: module.id,
      slug: lesson,
      title: content.title,
      description: target.objective,
      position: 0,
      durationMinutes: content.durationMinutes ?? 15,
    })
    await tx
      .insert(studioReleases)
      .values({ courseVersionId: version.id, lesson, revision })
  }
  const [active] = await tx
    .select({ revision: studioDrafts.revision })
    .from(studioDrafts)
    .where(
      and(eq(studioDrafts.lesson, lesson), eq(studioDrafts.phase, 'published')),
    )
  if (active) await setPhase(active.revision, 'archived', 'archive')
  await setPhase(revision, 'published')
}

export async function readPublishedLesson(db: TransactionalDatabase) {
  const [row] = await db
    .select({
      version: courseVersions.version,
      lesson: sql<
        import('../../shared/teaching/schema.ts').TeachingLesson
      >`${studioDrafts.content}->'lesson'`,
      grading: sql<Record<string, string>>`${studioDrafts.content}->'grading'`,
    })
    .from(studioReleases)
    .innerJoin(
      courseVersions,
      eq(courseVersions.id, studioReleases.courseVersionId),
    )
    .innerJoin(courses, eq(courses.id, courseVersions.courseId))
    .innerJoin(
      studioDrafts,
      and(
        eq(studioDrafts.lesson, studioReleases.lesson),
        eq(studioDrafts.revision, studioReleases.revision),
      ),
    )
    .where(
      and(
        eq(courses.slug, studioTestCourse),
        eq(studioDrafts.phase, 'published'),
      ),
    )
  return row
}
