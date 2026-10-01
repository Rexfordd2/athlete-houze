-- Sprint 4B.1: Additive orchestration query indexes

CREATE INDEX IF NOT EXISTS "notification_drafts_orchestration_run_id_idx" ON "notification_drafts" USING btree ("orchestration_run_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "notification_drafts_review_id_idx" ON "notification_drafts" USING btree ("review_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "orchestration_runs_athlete_id_created_at_idx" ON "orchestration_runs" USING btree ("athlete_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "orchestration_runs_athlete_id_status_idx" ON "orchestration_runs" USING btree ("athlete_id", "status");
