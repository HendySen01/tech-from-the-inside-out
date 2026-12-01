import { sql } from 'drizzle-orm'
import {
  check,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import type { LearningChange, QuizId } from '../../shared/learning.ts'
import { user } from './auth-schema.ts'
import { courseLessons, courseVersions } from './schema.ts'

const owner = () =>
  text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' })
const version = () =>
  uuid('course_version_id')
    .notNull()
    .references(() => courseVersions.id, { onDelete: 'restrict' })
const lesson = () =>
  uuid('lesson_id')
    .notNull()
    .references(() => courseLessons.id, { onDelete: 'restrict' })
const instant = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow()

export const learningRecords = pgTable(
  'learning_records',
  {
    userId: owner(),
    courseVersionId: version(),
    lessonId: lesson(),
    key: text('record_key').notNull(),
    change: jsonb('value').$type<LearningChange>().notNull(),
    output: text('experiment_output'),
    revision: integer().notNull().default(1),
    updatedAt: instant('updated_at'),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.courseVersionId, t.key] }),
    check('learning_records_positive_revision', sql`${t.revision} > 0`),
  ],
)

export const learningAttempts = pgTable(
  'learning_attempts',
  {
    userId: owner(),
    courseVersionId: version(),
    lessonId: lesson(),
    operationId: uuid('operation_id').notNull(),
    question: text('question_id').$type<QuizId>().notNull(),
    number: integer('attempt_number').notNull(),
    choice: text('choice_id').notNull(),
    score: integer().notNull(),
    submittedAt: instant('submitted_at'),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.operationId] }),
    unique('learning_attempts_question_number').on(
      t.userId,
      t.courseVersionId,
      t.question,
      t.number,
    ),
    check('learning_attempts_positive_number', sql`${t.number} > 0`),
    check('learning_attempts_binary_score', sql`${t.score} in (0, 1)`),
  ],
)

export const learningReceipts = pgTable(
  'learning_receipts',
  {
    userId: owner(),
    courseVersionId: version(),
    operationId: uuid('operation_id').notNull(),
    fingerprint: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.operationId] })],
)
