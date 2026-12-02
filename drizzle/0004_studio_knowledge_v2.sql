CREATE TABLE "studio_lesson_sources" (
	"lesson" text NOT NULL,
	"source_id" uuid NOT NULL,
	"selected" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "studio_lesson_sources_lesson_source_id_pk" PRIMARY KEY("lesson","source_id")
);
--> statement-breakpoint
CREATE TABLE "studio_quality_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lesson" text NOT NULL,
	"revision" integer NOT NULL,
	"category" text NOT NULL,
	"outcome" text NOT NULL,
	"note" text NOT NULL,
	"actor" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio_retrievals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lesson" text NOT NULL,
	"provider" text NOT NULL,
	"query" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"receipt" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "studio_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"url" text NOT NULL,
	"fingerprint" text NOT NULL,
	"provider" text NOT NULL,
	"title" text NOT NULL,
	"excerpt" text NOT NULL,
	"fetched_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"reviewer" text,
	CONSTRAINT "studio_source_version" UNIQUE("url","provider","fingerprint")
);
--> statement-breakpoint
ALTER TABLE "studio_lesson_sources" ADD CONSTRAINT "studio_lesson_sources_source_id_studio_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."studio_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "studio_quality_reviews" ADD CONSTRAINT "studio_quality_reviews_lesson_revision_studio_drafts_lesson_revision_fk" FOREIGN KEY ("lesson","revision") REFERENCES "public"."studio_drafts"("lesson","revision") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "studio_quality_reviews_revision" ON "studio_quality_reviews" USING btree ("lesson","revision","created_at");--> statement-breakpoint
CREATE INDEX "studio_retrieval_lesson_created" ON "studio_retrievals" USING btree ("lesson","created_at");