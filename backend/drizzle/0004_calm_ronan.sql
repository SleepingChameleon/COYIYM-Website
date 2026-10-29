ALTER TABLE "event_districts" ADD COLUMN "starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_districts" ADD COLUMN "ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_districts" ADD COLUMN "venue" varchar(300);--> statement-breakpoint
ALTER TABLE "event_districts" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "event_districts" ADD COLUMN "status" "publication_status" DEFAULT 'pending' NOT NULL;