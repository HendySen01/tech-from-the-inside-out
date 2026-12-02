import {
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  index,
  foreignKey,
} from 'drizzle-orm/pg-core'
import { user } from './auth-schema.ts'
import { courseVersions } from './schema.ts'
import type { Draft } from '../course-generation/protocol.ts'
import type { Checkpoint } from '../course-generation/modular.ts'
import type { Job } from '../course-generation/studio-history.ts'

export const accountRole = pgEnum('workspace_role', ['author', 'admin'])
export const workspaceRoles = pgTable('workspace_roles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  role: accountRole().notNull(),
  grantedAt: timestamp('granted_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
})

export const studioPhase = pgEnum('studio_phase', [
  'draft',
  'pending_review',
  'reviewed',
  'published',
  'archived',
])
export const studioDrafts = pgTable(
  'studio_drafts',
  {
    lesson: text().notNull(),
    revision: integer().notNull(),
    content: jsonb().$type<Draft>().notNull(),
    phase: studioPhase().default('draft').notNull(),
  },
  (t) => [primaryKey({ columns: [t.lesson, t.revision] })],
)

export const studioJobsTable = pgTable(
  'studio_jobs',
  {
    id: uuid().primaryKey(),
    lesson: text().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
    receipt: jsonb().$type<Job>().notNull(),
  },
  (t) => [index('studio_jobs_lesson_updated').on(t.lesson, t.updatedAt)],
)

export const studioResponses = pgTable(
  'studio_responses',
  {
    jobId: uuid('job_id')
      .notNull()
      .references(() => studioJobsTable.id),
    attempt: integer().notNull(),
    kind: text()
      .$type<import('../course-generation/persistence.ts').ResponseKind>()
      .notNull(),
    body: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.jobId, t.attempt, t.kind] })],
)

export const studioCheckpoints = pgTable(
  'studio_checkpoints',
  {
    id: uuid().primaryKey(),
    lesson: text().notNull(),
    checkpoint: jsonb().$type<Checkpoint>().notNull(),
  },
  (t) => [index('studio_checkpoints_lesson').on(t.lesson)],
)

export const studioEvents = pgTable(
  'studio_events',
  {
    id: uuid().defaultRandom().primaryKey(),
    lesson: text().notNull(),
    revision: integer().notNull(),
    action: text().notNull(),
    actor: text().notNull(),
    block: text(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('studio_events_revision').on(t.lesson, t.revision),
    foreignKey({
      columns: [t.lesson, t.revision],
      foreignColumns: [studioDrafts.lesson, studioDrafts.revision],
    }),
  ],
)

export const studioReleases = pgTable(
  'studio_releases',
  {
    courseVersionId: uuid('course_version_id')
      .primaryKey()
      .references(() => courseVersions.id),
    lesson: text().notNull(),
    revision: integer().notNull(),
  },
  (t) => [
    unique('studio_release_revision').on(t.lesson, t.revision),
    foreignKey({
      columns: [t.lesson, t.revision],
      foreignColumns: [studioDrafts.lesson, studioDrafts.revision],
    }),
  ],
)

export const studioSources = pgTable(
  'studio_sources',
  {
    id: uuid().defaultRandom().primaryKey(),
    url: text().notNull(),
    fingerprint: text().notNull(),
    provider: text().$type<'mock' | 'deepseek' | 'manual'>().notNull(),
    title: text().notNull(),
    excerpt: text().notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewer: text(),
  },
  (t) => [unique('studio_source_version').on(t.url, t.provider, t.fingerprint)],
)

export const studioLessonSources = pgTable(
  'studio_lesson_sources',
  {
    lesson: text().notNull(),
    sourceId: uuid('source_id')
      .notNull()
      .references(() => studioSources.id),
    selected: integer().default(1).notNull(),
  },
  (t) => [primaryKey({ columns: [t.lesson, t.sourceId] })],
)

export const studioRetrievals = pgTable(
  'studio_retrievals',
  {
    id: uuid().defaultRandom().primaryKey(),
    lesson: text().notNull(),
    provider: text().$type<'mock' | 'deepseek'>().notNull(),
    query: text(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    receipt: jsonb()
      .$type<import('../course-generation/knowledge-provider.ts').ToolReceipt>()
      .notNull(),
  },
  (t) => [index('studio_retrieval_lesson_created').on(t.lesson, t.createdAt)],
)

export const studioQualityReviews = pgTable(
  'studio_quality_reviews',
  {
    id: uuid().defaultRandom().primaryKey(),
    lesson: text().notNull(),
    revision: integer().notNull(),
    category: text().$type<'technical' | 'teaching'>().notNull(),
    outcome: text().$type<'passed' | 'changes-needed'>().notNull(),
    note: text().notNull(),
    actor: text().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.lesson, t.revision],
      foreignColumns: [studioDrafts.lesson, studioDrafts.revision],
    }),
    index('studio_quality_reviews_revision').on(
      t.lesson,
      t.revision,
      t.createdAt,
    ),
  ],
)
