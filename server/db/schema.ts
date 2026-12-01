import { sql } from 'drizzle-orm'
import {
  check,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'

const timestamps = () => ({
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
})

export const courses = pgTable('courses', {
  id: uuid().defaultRandom().primaryKey(),
  slug: text().notNull().unique(),
  title: text().notNull(),
  description: text().notNull(),
  ...timestamps(),
})

export const courseVersions = pgTable(
  'course_versions',
  {
    id: uuid().defaultRandom().primaryKey(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'restrict' }),
    version: integer().notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    ...timestamps(),
  },
  (t) => [
    unique('course_versions_course_version_key').on(t.courseId, t.version),
    check('course_versions_positive_version', sql`${t.version} > 0`),
  ],
)

export const courseModules = pgTable(
  'modules',
  {
    id: uuid().defaultRandom().primaryKey(),
    courseVersionId: uuid('course_version_id')
      .notNull()
      .references(() => courseVersions.id, { onDelete: 'restrict' }),
    slug: text().notNull(),
    title: text().notNull(),
    description: text().notNull(),
    position: integer().notNull(),
    ...timestamps(),
  },
  (t) => [
    unique('modules_version_slug_key').on(t.courseVersionId, t.slug),
    unique('modules_version_position_key').on(t.courseVersionId, t.position),
    check('modules_nonnegative_position', sql`${t.position} >= 0`),
  ],
)

export const courseLessons = pgTable(
  'lessons',
  {
    id: uuid().defaultRandom().primaryKey(),
    moduleId: uuid('module_id')
      .notNull()
      .references(() => courseModules.id, { onDelete: 'restrict' }),
    slug: text().notNull(),
    title: text().notNull(),
    description: text().notNull(),
    position: integer().notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    ...timestamps(),
  },
  (t) => [
    unique('lessons_module_slug_key').on(t.moduleId, t.slug),
    unique('lessons_module_position_key').on(t.moduleId, t.position),
    check('lessons_nonnegative_position', sql`${t.position} >= 0`),
    check('lessons_positive_duration', sql`${t.durationMinutes} > 0`),
  ],
)
