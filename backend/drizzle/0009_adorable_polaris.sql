ALTER TABLE "posts" ADD COLUMN "district_id" integer;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_district_id_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "posts_district_idx" ON "posts" USING btree ("district_id");
UPDATE posts SET district_id = u.district_id FROM users u WHERE posts.author_id = u.id;