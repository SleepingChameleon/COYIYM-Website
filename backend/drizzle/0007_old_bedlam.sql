CREATE TYPE "public"."event_type" AS ENUM('regular', 'church_feast');--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "event_type" "event_type" DEFAULT 'regular' NOT NULL;