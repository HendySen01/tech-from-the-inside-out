import { and, eq, sql } from 'drizzle-orm'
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
} from '../db/studio-schema.ts'
import type {
  DatabaseTransaction,
  TransactionalDatabase,
} from '../db/transactional.ts'
import { studioTestLesson, type GenerationLesson } from './catalog.ts'
import { studioStore, type Phase } from './studio-store.ts'

export const studioTestCourse = 'studio-test'
export type LifecycleAction =
  'submit' | 'approve' | 'reopen' | 'fork' | 'publish' | 'archive' | 'rollback'

export async function changeLifecycle(
  tx: DatabaseTransaction,
  target: GenerationLesson,
  actor: string,
  action: LifecycleAction,
  revision: number,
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

  if (lesson !== studioTestLesson.id)
    throw new Error('本阶段只开放 Studio 测试课程发布。')
  if (action === 'archive') {
    if (!hasPhase('published')) throw new Error('只有当前发布版本可归档。')
    await setPhase(revision, 'archived')
    return
  }
  if (action === 'publish' ? !hasPhase('reviewed') : !hasPhase('archived'))
    throw new Error('发布需要已审核版本，回滚需要已归档版本。')

  if (action === 'publish') {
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
