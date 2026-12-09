import { createHash } from 'node:crypto'
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  lte,
  or,
  sql,
} from 'drizzle-orm'
import {
  labLessons,
  learningCourse,
  learningKey,
  practiceId,
  practices,
  quizIds,
  quizzes,
  type CourseQuery,
  type CodingLearningChange,
  type LearningChange,
  type LearningOperation,
  type LearningRecord,
  type LearningSnapshot,
  type LessonId,
  type QuizAttempt,
} from '../../shared/learning.ts'
import { formalLessons, javascript } from '../../shared/javascript.ts'
import { presets } from '../../shared/simulation.ts'
import {
  learningAttempts,
  learningReceipts,
  learningRecords,
} from '../db/learning-schema.ts'
import {
  courses,
  courseVersions,
  courseModules,
  courseLessons,
} from '../db/schema.ts'
import type {
  DatabaseTransaction,
  TransactionalDatabase,
} from '../db/transactional.ts'
import { scoreQuiz } from '../teaching/grading.ts'
import { javascriptContent } from '../../src/teaching/content/javascript.ts'
import { studioDrafts, workspaceRoles } from '../db/studio-schema.ts'
import {
  readOfficialLesson,
  readOfficialReleases,
} from '../course-generation/publication.ts'

export class MissingCurriculum extends Error {}
export class ReusedOperation extends Error {}
export class RevisionConflict extends Error {
  constructor(readonly current: LearningRecord | null) {
    super('The learning record changed.')
  }
}

async function loadCurriculum(tx: DatabaseTransaction, course: CourseQuery) {
  if (
    course.course !== learningCourse.course ||
    course.version !== learningCourse.version
  ) {
    throw new MissingCurriculum()
  }
  const rows = await tx
    .select({
      courseVersionId: courseVersions.id,
      lessonId: courseLessons.id,
      slug: courseLessons.slug,
    })
    .from(courseVersions)
    .innerJoin(courses, eq(courses.id, courseVersions.courseId))
    .innerJoin(
      courseModules,
      and(
        eq(courseModules.courseVersionId, courseVersions.id),
        eq(courseModules.slug, javascript.module.slug),
      ),
    )
    .innerJoin(courseLessons, eq(courseLessons.moduleId, courseModules.id))
    .where(
      and(
        eq(courses.slug, course.course),
        eq(courseVersions.version, course.version),
        isNotNull(courseVersions.publishedAt),
      ),
    )
  const ids = new Map(rows.map(({ slug, lessonId }) => [slug, lessonId]))
  if (!rows.length || !javascript.lessons.every(({ id }) => ids.has(id)))
    throw new MissingCurriculum()
  return { courseVersionId: rows[0].courseVersionId, ids }
}

function lessonFor(change: LearningChange): LessonId {
  switch (change.kind) {
    case 'completion':
    case 'coding-challenge':
      return change.lesson
    case 'position':
      return change.target.page === 'classroom'
        ? change.target.lesson
        : labLessons[change.target.preset]
    case 'answer':
      return quizzes[change.question].lesson
    case 'practice':
      return practices[change.practice ?? practiceId]
    case 'draft':
    case 'experiment':
      return labLessons[change.preset]
  }
}

async function checkCodingActivity(
  tx: DatabaseTransaction,
  userId: string,
  change: CodingLearningChange,
) {
  const { edition, lesson } = change
  let blocks
  if (edition.kind === 'draft') {
    const [membership] = await tx
      .select({ role: workspaceRoles.role })
      .from(workspaceRoles)
      .where(eq(workspaceRoles.userId, userId))
    if (!membership) throw new MissingCurriculum()
    const [row] = await tx
      .select({ content: studioDrafts.content })
      .from(studioDrafts)
      .where(
        and(
          eq(studioDrafts.lesson, lesson),
          eq(studioDrafts.revision, edition.revision),
        ),
      )
    blocks = row?.content.lesson.blocks
  } else if (edition.kind === 'release') {
    blocks = (await readOfficialLesson(tx, lesson, edition.revision))?.lesson
      .blocks
  } else {
    blocks = javascriptContent.modules
      .flatMap(({ lessons }) => lessons)
      .find(({ id }) => id === lesson)?.blocks
  }
  const activity = blocks?.find(({ id }) => id === change.block)
  if (
    activity?.type !== 'coding-challenge' ||
    activity.version !== change.version ||
    (change.progress.summary &&
      change.progress.summary.total !== activity.challenge.plan.tests.length)
  )
    throw new MissingCurriculum()
}

function recordLesson(ids: Map<string, string>, change: LearningChange) {
  const id = ids.get(lessonFor(change))
  if (id) return id
  // A Studio draft can predate the course lesson's publication and catalog row.
  // The versioned Studio identity remains in the record key and payload.
  if (change.kind === 'coding-challenge' && change.edition.kind === 'draft')
    return ids.get(formalLessons[0].id)
}

const recordFields = {
  key: learningRecords.key,
  revision: learningRecords.revision,
  change: learningRecords.change,
  output: learningRecords.output,
  updatedAt: learningRecords.updatedAt,
}
function toRecord(
  row: Omit<LearningRecord, 'updatedAt'> & { updatedAt: Date },
): LearningRecord {
  return { ...row, updatedAt: row.updatedAt.toISOString() }
}
const attemptFields = {
  number: learningAttempts.number,
  choice: learningAttempts.choice,
  score: learningAttempts.score,
  submittedAt: learningAttempts.submittedAt,
}
function toAttempt(
  row: Omit<QuizAttempt, 'submittedAt'> & { submittedAt: Date },
): QuizAttempt {
  return { ...row, submittedAt: row.submittedAt.toISOString() }
}

export async function readLearning(
  db: TransactionalDatabase,
  userId: string,
  course: CourseQuery,
) {
  return db.transaction(
    async (tx) => {
      const { courseVersionId } = await loadCurriculum(tx, course)
      const records = (
        await tx
          .select(recordFields)
          .from(learningRecords)
          .where(
            and(
              eq(learningRecords.userId, userId),
              eq(learningRecords.courseVersionId, courseVersionId),
            ),
          )
      ).map(toRecord)
      const ranked = tx
        .select({
          ...attemptFields,
          question: learningAttempts.question,
          recentRank:
            sql<number>`row_number() over (partition by ${learningAttempts.question} order by ${learningAttempts.number} desc)`.as(
              'recent_rank',
            ),
          firstRank:
            sql<number>`row_number() over (partition by ${learningAttempts.question} order by ${learningAttempts.number})`.as(
              'first_rank',
            ),
        })
        .from(learningAttempts)
        .where(
          and(
            eq(learningAttempts.userId, userId),
            eq(learningAttempts.courseVersionId, courseVersionId),
            inArray(learningAttempts.question, quizIds),
          ),
        )
        .as('ranked_attempts')
      const attempts = await tx
        .select({
          question: ranked.question,
          number: ranked.number,
          choice: ranked.choice,
          score: ranked.score,
          submittedAt: ranked.submittedAt,
          recent: sql<boolean>`${ranked.recentRank} <= 20`,
          first: sql<boolean>`${ranked.firstRank} = 1`,
        })
        .from(ranked)
        .where(or(lte(ranked.recentRank, 20), eq(ranked.firstRank, 1)))
        .orderBy(asc(ranked.question), desc(ranked.number))
      const history: LearningSnapshot['history'] = {}
      for (const { question, recent, first, ...fields } of attempts) {
        const entry = (history[question] ??= { recent: [] })
        const attempt = toAttempt(fields)
        if (recent) entry.recent.push(attempt)
        if (first) entry.first = attempt
      }
      const done = new Set(
        records.flatMap(({ change }) =>
          change.kind === 'completion' && change.done ? [change.lesson] : [],
        ),
      )
      return {
        records,
        history,
        courseComplete: [
          ...formalLessons.map(({ id }) => id),
          ...(await readOfficialReleases(tx)).map(({ lesson }) => lesson.id),
        ].every((id) => done.has(id as LessonId)),
      }
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  )
}

export async function writeLearning(
  db: TransactionalDatabase,
  userId: string,
  course: CourseQuery,
  operation: LearningOperation,
) {
  return db.transaction(async (tx) => {
    const { courseVersionId, ids } = await loadCurriculum(tx, course)
    const { id: operationId, baseRevision, change } = operation
    const lessonId = recordLesson(ids, change)
    if (!lessonId) throw new MissingCurriculum()
    if (change.kind === 'coding-challenge')
      await checkCodingActivity(tx, userId, change)
    const fingerprint = createHash('sha256')
      .update(JSON.stringify([courseVersionId, baseRevision, change]))
      .digest('hex')
    const ack = await tx
      .insert(learningReceipts)
      .values({ userId, courseVersionId, operationId, fingerprint })
      .onConflictDoNothing()
      .returning({ operationId: learningReceipts.operationId })
    const key = learningKey(change)
    const match = and(
      eq(learningRecords.userId, userId),
      eq(learningRecords.courseVersionId, courseVersionId),
      eq(learningRecords.key, key),
    )

    async function readCurrent() {
      const [row] = await tx
        .select(recordFields)
        .from(learningRecords)
        .where(match)
      return row ? toRecord(row) : null
    }

    if (!ack.length) {
      const [previous] = await tx
        .select({ fingerprint: learningReceipts.fingerprint })
        .from(learningReceipts)
        .where(
          and(
            eq(learningReceipts.userId, userId),
            eq(learningReceipts.operationId, operationId),
          ),
        )
      if (previous?.fingerprint !== fingerprint) throw new ReusedOperation()
      return { replayed: true, record: await readCurrent() }
    }

    const output =
      change.kind === 'experiment'
        ? (presets[change.preset].frames.at(-1)?.output ?? null)
        : null
    const patch = { lessonId, change, output }
    const [row] =
      baseRevision === 0
        ? await tx
            .insert(learningRecords)
            .values({ userId, courseVersionId, key, ...patch })
            .onConflictDoNothing()
            .returning(recordFields)
        : await tx
            .update(learningRecords)
            .set({
              ...patch,
              revision: sql`${learningRecords.revision} + 1`,
              updatedAt: sql`now()`,
            })
            .where(and(match, eq(learningRecords.revision, baseRevision)))
            .returning(recordFields)
    if (!row) throw new RevisionConflict(await readCurrent())

    if (change.kind === 'answer' && change.choice !== null) {
      // The successful record update locks this question until its attempt commits.
      const { question, choice } = change
      const [last] = await tx
        .select({ number: learningAttempts.number })
        .from(learningAttempts)
        .where(
          and(
            eq(learningAttempts.userId, userId),
            eq(learningAttempts.courseVersionId, courseVersionId),
            eq(learningAttempts.question, question),
          ),
        )
        .orderBy(desc(learningAttempts.number))
        .limit(1)
      await tx.insert(learningAttempts).values({
        userId,
        courseVersionId,
        lessonId,
        operationId,
        question,
        choice,
        number: (last?.number ?? 0) + 1,
        score: scoreQuiz(question, choice),
      })
    }
    return { replayed: false, record: toRecord(row) }
  })
}

export async function importLearning(
  db: TransactionalDatabase,
  userId: string,
  course: CourseQuery,
  changes: LearningChange[],
) {
  return db.transaction(async (tx) => {
    const { courseVersionId, ids } = await loadCurriculum(tx, course)
    for (const change of changes) {
      if (!recordLesson(ids, change)) throw new MissingCurriculum()
      if (change.kind === 'coding-challenge') {
        if (change.edition.kind === 'draft') throw new MissingCurriculum()
        await checkCodingActivity(tx, userId, change)
      }
    }
    // Acquire conflicting keys in the same order if imports overlap across tabs.
    const unique = new Map(
      changes.map((change) => [learningKey(change), change]),
    )
    const rows = await tx
      .insert(learningRecords)
      .values(
        [...unique.keys()].sort().map((key) => {
          const change = unique.get(key)!
          return {
            userId,
            courseVersionId,
            key,
            lessonId: recordLesson(ids, change)!,
            change,
          }
        }),
      )
      .onConflictDoNothing()
      .returning(recordFields)
    return rows.map(toRecord)
  })
}
