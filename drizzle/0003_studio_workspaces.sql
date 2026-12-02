CREATE TYPE "public"."workspace_role" AS ENUM('author', 'admin');--> statement-breakpoint
CREATE TYPE "public"."studio_phase" AS ENUM('draft', 'pending_review', 'reviewed', 'published', 'archived');--> statement-breakpoint
CREATE TABLE "studio_checkpoints" (
	"id" uuid PRIMARY KEY NOT NULL,
	"lesson" text NOT NULL,
	"checkpoint" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio_drafts" (
	"lesson" text NOT NULL,
	"revision" integer NOT NULL,
	"content" jsonb NOT NULL,
	"phase" "studio_phase" DEFAULT 'draft' NOT NULL,
	CONSTRAINT "studio_drafts_lesson_revision_pk" PRIMARY KEY("lesson","revision")
);
--> statement-breakpoint
CREATE TABLE "studio_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lesson" text NOT NULL,
	"revision" integer NOT NULL,
	"action" text NOT NULL,
	"actor" text NOT NULL,
	"block" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio_jobs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"lesson" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"receipt" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio_releases" (
	"course_version_id" uuid PRIMARY KEY NOT NULL,
	"lesson" text NOT NULL,
	"revision" integer NOT NULL,
	CONSTRAINT "studio_release_revision" UNIQUE("lesson","revision")
);
--> statement-breakpoint
CREATE TABLE "studio_responses" (
	"job_id" uuid NOT NULL,
	"attempt" integer NOT NULL,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	CONSTRAINT "studio_responses_job_id_attempt_kind_pk" PRIMARY KEY("job_id","attempt","kind")
);
--> statement-breakpoint
CREATE TABLE "workspace_roles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"role" "workspace_role" NOT NULL,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "studio_events" ADD CONSTRAINT "studio_events_lesson_revision_studio_drafts_lesson_revision_fk" FOREIGN KEY ("lesson","revision") REFERENCES "public"."studio_drafts"("lesson","revision") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio_releases" ADD CONSTRAINT "studio_releases_course_version_id_course_versions_id_fk" FOREIGN KEY ("course_version_id") REFERENCES "public"."course_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio_releases" ADD CONSTRAINT "studio_releases_lesson_revision_studio_drafts_lesson_revision_fk" FOREIGN KEY ("lesson","revision") REFERENCES "public"."studio_drafts"("lesson","revision") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio_responses" ADD CONSTRAINT "studio_responses_job_id_studio_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."studio_jobs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_roles" ADD CONSTRAINT "workspace_roles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "studio_checkpoints_lesson" ON "studio_checkpoints" USING btree ("lesson");--> statement-breakpoint
CREATE INDEX "studio_events_revision" ON "studio_events" USING btree ("lesson","revision");--> statement-breakpoint
CREATE INDEX "studio_jobs_lesson_updated" ON "studio_jobs" USING btree ("lesson","updated_at");