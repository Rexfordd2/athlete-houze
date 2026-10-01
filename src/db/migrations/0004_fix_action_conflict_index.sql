-- Fix partial unique index so ON CONFLICT (plan_id, action_key) works with Drizzle

DROP INDEX IF EXISTS "autopilot_actions_plan_action_key_unique";
--> statement-breakpoint
CREATE UNIQUE INDEX "autopilot_actions_plan_action_key_unique"
  ON "autopilot_actions" ("plan_id", "action_key");
