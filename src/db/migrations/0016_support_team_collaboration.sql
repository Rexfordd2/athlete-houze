-- Additive Phase 8 support-team invitations + check-ins
-- Extends 0015 stakeholder links; does not replace auth.

ALTER TYPE "public"."graph_audit_action" ADD VALUE IF NOT EXISTS 'invite_issued';--> statement-breakpoint
ALTER TYPE "public"."graph_audit_action" ADD VALUE IF NOT EXISTS 'invite_accepted';--> statement-breakpoint
ALTER TYPE "public"."graph_audit_action" ADD VALUE IF NOT EXISTS 'invite_expired';--> statement-breakpoint
ALTER TYPE "public"."graph_audit_action" ADD VALUE IF NOT EXISTS 'role_change';--> statement-breakpoint
ALTER TYPE "public"."graph_audit_action" ADD VALUE IF NOT EXISTS 'operator_access';--> statement-breakpoint

CREATE TYPE "public"."stakeholder_invitation_status" AS ENUM('pending', 'accepted', 'expired', 'revoked', 'superseded');--> statement-breakpoint
CREATE TYPE "public"."stakeholder_delivery_channel" AS ENUM('copy_link', 'email', 'operator_hand_off');--> statement-breakpoint
CREATE TYPE "public"."stakeholder_delivery_status" AS ENUM('link_ready', 'email_queued', 'email_sent', 'email_failed', 'not_applicable');--> statement-breakpoint
CREATE TYPE "public"."support_check_in_kind" AS ENUM('athlete_checkin', 'parent_pulse', 'coach_verification', 'trainer_checkin', 'operator_review');--> statement-breakpoint
CREATE TYPE "public"."support_check_in_request_status" AS ENUM('open', 'completed', 'dismissed', 'expired');--> statement-breakpoint

ALTER TABLE "athlete_stakeholder_links" ADD COLUMN IF NOT EXISTS "authorized_domains" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "athlete_stakeholder_invitations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "stakeholder_link_id" uuid NOT NULL,
  "athlete_id" uuid NOT NULL,
  "role" "stakeholder_role" NOT NULL,
  "token_hash" text NOT NULL,
  "token_prefix" text,
  "status" "stakeholder_invitation_status" DEFAULT 'pending' NOT NULL,
  "delivery_channel" "stakeholder_delivery_channel" DEFAULT 'copy_link' NOT NULL,
  "delivery_status" "stakeholder_delivery_status" DEFAULT 'link_ready' NOT NULL,
  "delivery_detail" text,
  "expires_at" timestamp with time zone NOT NULL,
  "accepted_at" timestamp with time zone,
  "accepted_user_id" uuid,
  "created_by_user_id" uuid,
  "created_by_label" text,
  "revoked_at" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "athlete_support_check_in_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "stakeholder_link_id" uuid,
  "kind" "support_check_in_kind" NOT NULL,
  "trigger_key" text NOT NULL,
  "status" "support_check_in_request_status" DEFAULT 'open' NOT NULL,
  "visibility" "athlete_data_visibility" NOT NULL,
  "due_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "completed_check_in_id" uuid,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "athlete_support_check_ins" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "stakeholder_link_id" uuid,
  "request_id" uuid,
  "kind" "support_check_in_kind" NOT NULL,
  "role" "stakeholder_role",
  "visibility" "athlete_data_visibility" NOT NULL,
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "actor_user_id" uuid,
  "actor_label" text,
  "submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint

ALTER TABLE "athlete_stakeholder_invitations" ADD CONSTRAINT "athlete_stakeholder_invitations_stakeholder_link_id_athlete_stakeholder_links_id_fk" FOREIGN KEY ("stakeholder_link_id") REFERENCES "public"."athlete_stakeholder_links"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_stakeholder_invitations" ADD CONSTRAINT "athlete_stakeholder_invitations_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_stakeholder_invitations" ADD CONSTRAINT "athlete_stakeholder_invitations_accepted_user_id_users_id_fk" FOREIGN KEY ("accepted_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_stakeholder_invitations" ADD CONSTRAINT "athlete_stakeholder_invitations_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_support_check_in_requests" ADD CONSTRAINT "athlete_support_check_in_requests_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_support_check_in_requests" ADD CONSTRAINT "athlete_support_check_in_requests_stakeholder_link_id_athlete_stakeholder_links_id_fk" FOREIGN KEY ("stakeholder_link_id") REFERENCES "public"."athlete_stakeholder_links"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_support_check_ins" ADD CONSTRAINT "athlete_support_check_ins_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_support_check_ins" ADD CONSTRAINT "athlete_support_check_ins_stakeholder_link_id_athlete_stakeholder_links_id_fk" FOREIGN KEY ("stakeholder_link_id") REFERENCES "public"."athlete_stakeholder_links"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_support_check_ins" ADD CONSTRAINT "athlete_support_check_ins_request_id_athlete_support_check_in_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."athlete_support_check_in_requests"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "athlete_support_check_ins" ADD CONSTRAINT "athlete_support_check_ins_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "athlete_stakeholder_invitations_token_hash_unique" ON "athlete_stakeholder_invitations" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_stakeholder_invitations_link_status_idx" ON "athlete_stakeholder_invitations" USING btree ("stakeholder_link_id","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_stakeholder_invitations_athlete_status_expires_idx" ON "athlete_stakeholder_invitations" USING btree ("athlete_id","status","expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_support_check_in_requests_athlete_status_idx" ON "athlete_support_check_in_requests" USING btree ("athlete_id","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_support_check_in_requests_kind_status_idx" ON "athlete_support_check_in_requests" USING btree ("kind","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_support_check_ins_athlete_submitted_idx" ON "athlete_support_check_ins" USING btree ("athlete_id","submitted_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_support_check_ins_kind_idx" ON "athlete_support_check_ins" USING btree ("kind");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "athlete_support_check_ins_visibility_idx" ON "athlete_support_check_ins" USING btree ("visibility");
