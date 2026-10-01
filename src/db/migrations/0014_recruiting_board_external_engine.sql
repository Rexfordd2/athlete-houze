-- Durable external recruiting-engine job tracking on sessions

ALTER TABLE "recruiting_board_sessions" ADD COLUMN "external_job_id" text;
--> statement-breakpoint
ALTER TABLE "recruiting_board_sessions" ADD COLUMN "engine_mode" text;
--> statement-breakpoint
ALTER TABLE "recruiting_board_sessions" ADD COLUMN "engine_status" text;
--> statement-breakpoint
ALTER TABLE "recruiting_board_sessions" ADD COLUMN "last_polled_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "recruiting_board_sessions" ADD COLUMN "next_poll_after" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "recruiting_board_sessions" ADD COLUMN "engine_public_error" text;
--> statement-breakpoint
ALTER TABLE "recruiting_board_sessions" ADD COLUMN "engine_internal_error_code" text;
--> statement-breakpoint
CREATE INDEX "recruiting_board_sessions_external_job_id_idx" ON "recruiting_board_sessions" USING btree ("external_job_id");
--> statement-breakpoint
CREATE INDEX "recruiting_board_sessions_next_poll_after_idx" ON "recruiting_board_sessions" USING btree ("next_poll_after");
