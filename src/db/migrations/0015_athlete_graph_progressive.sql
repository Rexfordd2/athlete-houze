-- Additive Athlete Graph progressive foundation (Phase 4)
-- Catalog attribute seed included (not demo athlete PII).
-- Rollback: see docs/ATHLETE_GRAPH_MIGRATION_PLAN.md and docs/ATHLETE_GRAPH_ROLLBACK.md

CREATE TYPE "public"."athlete_graph_domain" AS ENUM(
  'physical_capacity',
  'movement_quality',
  'game_processing',
  'sport_skill_iq',
  'recovery_availability',
  'mindset_behavior',
  'academic_life_stability',
  'opportunity_identity'
);
--> statement-breakpoint
CREATE TYPE "public"."athlete_data_visibility" AS ENUM(
  'athlete_private',
  'athlete_and_guardian',
  'support_team',
  'coach_relevant',
  'share_safe_passport',
  'operator_only'
);
--> statement-breakpoint
CREATE TYPE "public"."observation_source" AS ENUM(
  'athlete_self',
  'guardian',
  'coach',
  'trainer',
  'operator',
  'imported',
  'system_derived'
);
--> statement-breakpoint
CREATE TYPE "public"."observation_value_type" AS ENUM(
  'number',
  'text',
  'boolean',
  'ordinal',
  'json'
);
--> statement-breakpoint
CREATE TYPE "public"."evidence_kind" AS ENUM(
  'metric',
  'note',
  'media_ref',
  'assessment',
  'recruiting_citation',
  'engagement',
  'other'
);
--> statement-breakpoint
CREATE TYPE "public"."domain_goal_status" AS ENUM(
  'draft',
  'active',
  'paused',
  'achieved',
  'abandoned',
  'archived'
);
--> statement-breakpoint
CREATE TYPE "public"."domain_barrier_status" AS ENUM(
  'open',
  'mitigating',
  'resolved',
  'accepted',
  'archived'
);
--> statement-breakpoint
CREATE TYPE "public"."enrichment_request_status" AS ENUM(
  'requested',
  'reminded',
  'completed',
  'dismissed',
  'expired',
  'cancelled'
);
--> statement-breakpoint
CREATE TYPE "public"."stakeholder_role" AS ENUM(
  'guardian',
  'coach',
  'trainer',
  'operator',
  'other'
);
--> statement-breakpoint
CREATE TYPE "public"."stakeholder_link_status" AS ENUM(
  'invited',
  'active',
  'paused',
  'revoked'
);
--> statement-breakpoint
CREATE TYPE "public"."trend_direction" AS ENUM(
  'up',
  'flat',
  'down',
  'insufficient_data'
);
--> statement-breakpoint
CREATE TYPE "public"."trend_window" AS ENUM(
  '7d',
  '28d',
  '90d',
  'season',
  'custom'
);
--> statement-breakpoint
CREATE TYPE "public"."graph_audit_action" AS ENUM(
  'create',
  'update',
  'archive',
  'restore',
  'visibility_change',
  'read_sensitive',
  'enrichment_complete',
  'bind_action',
  'seed_import'
);
--> statement-breakpoint
CREATE TABLE "athlete_graph_attribute_definitions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "domain" "athlete_graph_domain" NOT NULL,
  "attribute_key" text NOT NULL,
  "label" text NOT NULL,
  "description" text,
  "value_type" "observation_value_type" NOT NULL,
  "unit" text,
  "ordinal_labels" jsonb,
  "is_active" boolean DEFAULT true NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "default_visibility" "athlete_data_visibility" NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "athlete_graph_attr_defs_domain_key_unique" ON "athlete_graph_attribute_definitions" USING btree ("domain","attribute_key");
--> statement-breakpoint
CREATE INDEX "athlete_graph_attr_defs_domain_active_sort_idx" ON "athlete_graph_attribute_definitions" USING btree ("domain","is_active","sort_order");
--> statement-breakpoint
CREATE TABLE "athlete_graph_evidence" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "domain" "athlete_graph_domain",
  "visibility" "athlete_data_visibility" NOT NULL,
  "kind" "evidence_kind" NOT NULL,
  "title" text NOT NULL,
  "summary" text,
  "uri" text,
  "confidence_score" real,
  "passport_proof_card_id" uuid,
  "source_entity_type" text,
  "source_entity_id" text,
  "approval_status" "approval_status" DEFAULT 'draft' NOT NULL,
  "recorded_by_user_id" uuid,
  "recorded_by_label" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "archived_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_observations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "attribute_definition_id" uuid NOT NULL,
  "domain" "athlete_graph_domain" NOT NULL,
  "visibility" "athlete_data_visibility" NOT NULL,
  "source" "observation_source" NOT NULL,
  "source_system" text,
  "value_number" real,
  "value_text" text,
  "value_boolean" boolean,
  "value_ordinal" integer,
  "value_json" jsonb,
  "unit" text,
  "observed_at" timestamp with time zone NOT NULL,
  "recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
  "recorded_by_user_id" uuid,
  "recorded_by_label" text,
  "evidence_id" uuid,
  "confidence_score" real,
  "interpretation" text,
  "recommended_action" text,
  "action_owner" text,
  "action_owner_user_id" uuid,
  "recommended_autopilot_action_id" uuid,
  "review_at" timestamp with time zone,
  "notes" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "archived_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_domain_goals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "domain" "athlete_graph_domain" NOT NULL,
  "visibility" "athlete_data_visibility" NOT NULL,
  "title" text NOT NULL,
  "description" text,
  "status" "domain_goal_status" DEFAULT 'draft' NOT NULL,
  "target_summary" text,
  "target_attribute_definition_id" uuid,
  "target_value_number" real,
  "due_at" timestamp with time zone,
  "priority" "action_priority" DEFAULT 'medium' NOT NULL,
  "created_by_user_id" uuid,
  "created_by_label" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "archived_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_domain_barriers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "domain" "athlete_graph_domain" NOT NULL,
  "goal_id" uuid,
  "visibility" "athlete_data_visibility" NOT NULL,
  "title" text NOT NULL,
  "description" text,
  "status" "domain_barrier_status" DEFAULT 'open' NOT NULL,
  "mitigation_notes" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "archived_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_graph_action_bindings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "autopilot_action_id" uuid NOT NULL,
  "domain" "athlete_graph_domain" NOT NULL,
  "goal_id" uuid,
  "barrier_id" uuid,
  "visibility" "athlete_data_visibility" NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_domain_assessment_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "domain" "athlete_graph_domain" NOT NULL,
  "visibility" "athlete_data_visibility" NOT NULL,
  "performance_assessment_id" uuid,
  "assessment_report_id" uuid,
  "evidence_id" uuid,
  "label" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_domain_trends" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "domain" "athlete_graph_domain" NOT NULL,
  "attribute_definition_id" uuid,
  "attribute_key" text,
  "visibility" "athlete_data_visibility" NOT NULL,
  "window" "trend_window" NOT NULL,
  "window_start" timestamp with time zone NOT NULL,
  "window_end" timestamp with time zone NOT NULL,
  "direction" "trend_direction" NOT NULL,
  "score_delta" real,
  "sample_count" integer DEFAULT 0 NOT NULL,
  "inputs_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "computed_at" timestamp with time zone NOT NULL,
  "computed_by_label" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_stakeholder_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "user_id" uuid,
  "guardian_id" uuid,
  "role" "stakeholder_role" NOT NULL,
  "status" "stakeholder_link_status" DEFAULT 'invited' NOT NULL,
  "display_label" text,
  "can_read_scopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "can_write_scopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "invited_at" timestamp with time zone,
  "activated_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_profile_enrichment_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "domain" "athlete_graph_domain" NOT NULL,
  "attribute_definition_id" uuid,
  "attribute_key" text,
  "visibility" "athlete_data_visibility" NOT NULL,
  "reason" text NOT NULL,
  "status" "enrichment_request_status" DEFAULT 'requested' NOT NULL,
  "priority" "action_priority" DEFAULT 'medium' NOT NULL,
  "requested_by_user_id" uuid,
  "requested_by_label" text,
  "due_at" timestamp with time zone,
  "completed_observation_id" uuid,
  "completed_at" timestamp with time zone,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "archived_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_engagement_evidence" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid NOT NULL,
  "domain" "athlete_graph_domain",
  "visibility" "athlete_data_visibility" NOT NULL,
  "stage_key" text NOT NULL,
  "title" text NOT NULL,
  "summary" text,
  "observed_at" timestamp with time zone NOT NULL,
  "evidence_id" uuid,
  "source_entity_type" text,
  "source_entity_id" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "archived_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "athlete_graph_audit_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "athlete_id" uuid,
  "actor_user_id" uuid,
  "actor_label" text,
  "action" "graph_audit_action" NOT NULL,
  "entity_type" text NOT NULL,
  "entity_id" text NOT NULL,
  "visibility_before" "athlete_data_visibility",
  "visibility_after" "athlete_data_visibility",
  "summary" text,
  "before_json" jsonb,
  "after_json" jsonb,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "athlete_graph_evidence" ADD CONSTRAINT "athlete_graph_evidence_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_graph_evidence" ADD CONSTRAINT "athlete_graph_evidence_passport_proof_card_id_passport_proof_cards_id_fk" FOREIGN KEY ("passport_proof_card_id") REFERENCES "public"."passport_proof_cards"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_graph_evidence" ADD CONSTRAINT "athlete_graph_evidence_recorded_by_user_id_users_id_fk" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_observations" ADD CONSTRAINT "athlete_observations_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_observations" ADD CONSTRAINT "athlete_observations_attribute_definition_id_athlete_graph_attribute_definitions_id_fk" FOREIGN KEY ("attribute_definition_id") REFERENCES "public"."athlete_graph_attribute_definitions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_observations" ADD CONSTRAINT "athlete_observations_recorded_by_user_id_users_id_fk" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_observations" ADD CONSTRAINT "athlete_observations_evidence_id_athlete_graph_evidence_id_fk" FOREIGN KEY ("evidence_id") REFERENCES "public"."athlete_graph_evidence"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_observations" ADD CONSTRAINT "athlete_observations_action_owner_user_id_users_id_fk" FOREIGN KEY ("action_owner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_observations" ADD CONSTRAINT "athlete_observations_recommended_autopilot_action_id_autopilot_actions_id_fk" FOREIGN KEY ("recommended_autopilot_action_id") REFERENCES "public"."autopilot_actions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_domain_goals" ADD CONSTRAINT "athlete_domain_goals_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_domain_goals" ADD CONSTRAINT "athlete_domain_goals_target_attribute_definition_id_athlete_graph_attribute_definitions_id_fk" FOREIGN KEY ("target_attribute_definition_id") REFERENCES "public"."athlete_graph_attribute_definitions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_domain_goals" ADD CONSTRAINT "athlete_domain_goals_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_domain_barriers" ADD CONSTRAINT "athlete_domain_barriers_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_domain_barriers" ADD CONSTRAINT "athlete_domain_barriers_goal_id_athlete_domain_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."athlete_domain_goals"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_graph_action_bindings" ADD CONSTRAINT "athlete_graph_action_bindings_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_graph_action_bindings" ADD CONSTRAINT "athlete_graph_action_bindings_autopilot_action_id_autopilot_actions_id_fk" FOREIGN KEY ("autopilot_action_id") REFERENCES "public"."autopilot_actions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_graph_action_bindings" ADD CONSTRAINT "athlete_graph_action_bindings_goal_id_athlete_domain_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."athlete_domain_goals"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_graph_action_bindings" ADD CONSTRAINT "athlete_graph_action_bindings_barrier_id_athlete_domain_barriers_id_fk" FOREIGN KEY ("barrier_id") REFERENCES "public"."athlete_domain_barriers"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_domain_assessment_links" ADD CONSTRAINT "athlete_domain_assessment_links_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_domain_assessment_links" ADD CONSTRAINT "athlete_domain_assessment_links_performance_assessment_id_performance_assessments_id_fk" FOREIGN KEY ("performance_assessment_id") REFERENCES "public"."performance_assessments"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_domain_assessment_links" ADD CONSTRAINT "athlete_domain_assessment_links_assessment_report_id_athlete_assessment_reports_id_fk" FOREIGN KEY ("assessment_report_id") REFERENCES "public"."athlete_assessment_reports"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_domain_assessment_links" ADD CONSTRAINT "athlete_domain_assessment_links_evidence_id_athlete_graph_evidence_id_fk" FOREIGN KEY ("evidence_id") REFERENCES "public"."athlete_graph_evidence"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_domain_trends" ADD CONSTRAINT "athlete_domain_trends_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_domain_trends" ADD CONSTRAINT "athlete_domain_trends_attribute_definition_id_athlete_graph_attribute_definitions_id_fk" FOREIGN KEY ("attribute_definition_id") REFERENCES "public"."athlete_graph_attribute_definitions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_stakeholder_links" ADD CONSTRAINT "athlete_stakeholder_links_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_stakeholder_links" ADD CONSTRAINT "athlete_stakeholder_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_stakeholder_links" ADD CONSTRAINT "athlete_stakeholder_links_guardian_id_guardians_id_fk" FOREIGN KEY ("guardian_id") REFERENCES "public"."guardians"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_profile_enrichment_requests" ADD CONSTRAINT "athlete_profile_enrichment_requests_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_profile_enrichment_requests" ADD CONSTRAINT "athlete_profile_enrichment_requests_attribute_definition_id_athlete_graph_attribute_definitions_id_fk" FOREIGN KEY ("attribute_definition_id") REFERENCES "public"."athlete_graph_attribute_definitions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_profile_enrichment_requests" ADD CONSTRAINT "athlete_profile_enrichment_requests_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_profile_enrichment_requests" ADD CONSTRAINT "athlete_profile_enrichment_requests_completed_observation_id_athlete_observations_id_fk" FOREIGN KEY ("completed_observation_id") REFERENCES "public"."athlete_observations"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_engagement_evidence" ADD CONSTRAINT "athlete_engagement_evidence_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_engagement_evidence" ADD CONSTRAINT "athlete_engagement_evidence_evidence_id_athlete_graph_evidence_id_fk" FOREIGN KEY ("evidence_id") REFERENCES "public"."athlete_graph_evidence"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_graph_audit_events" ADD CONSTRAINT "athlete_graph_audit_events_athlete_id_athletes_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."athletes"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "athlete_graph_audit_events" ADD CONSTRAINT "athlete_graph_audit_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "athlete_graph_evidence_athlete_domain_created_idx" ON "athlete_graph_evidence" USING btree ("athlete_id","domain","created_at");
--> statement-breakpoint
CREATE INDEX "athlete_graph_evidence_athlete_visibility_idx" ON "athlete_graph_evidence" USING btree ("athlete_id","visibility");
--> statement-breakpoint
CREATE INDEX "athlete_graph_evidence_passport_proof_card_idx" ON "athlete_graph_evidence" USING btree ("passport_proof_card_id");
--> statement-breakpoint
CREATE INDEX "athlete_graph_evidence_source_entity_idx" ON "athlete_graph_evidence" USING btree ("source_entity_type","source_entity_id");
--> statement-breakpoint
CREATE INDEX "athlete_observations_athlete_domain_observed_idx" ON "athlete_observations" USING btree ("athlete_id","domain","observed_at");
--> statement-breakpoint
CREATE INDEX "athlete_observations_athlete_visibility_idx" ON "athlete_observations" USING btree ("athlete_id","visibility");
--> statement-breakpoint
CREATE INDEX "athlete_observations_attr_observed_idx" ON "athlete_observations" USING btree ("attribute_definition_id","observed_at");
--> statement-breakpoint
CREATE INDEX "athlete_observations_active_attr_observed_idx" ON "athlete_observations" USING btree ("athlete_id","attribute_definition_id","observed_at") WHERE "archived_at" IS NULL;
--> statement-breakpoint
CREATE INDEX "athlete_domain_goals_athlete_domain_status_idx" ON "athlete_domain_goals" USING btree ("athlete_id","domain","status");
--> statement-breakpoint
CREATE INDEX "athlete_domain_goals_athlete_visibility_idx" ON "athlete_domain_goals" USING btree ("athlete_id","visibility");
--> statement-breakpoint
CREATE INDEX "athlete_domain_goals_athlete_due_idx" ON "athlete_domain_goals" USING btree ("athlete_id","due_at");
--> statement-breakpoint
CREATE INDEX "athlete_domain_barriers_athlete_domain_status_idx" ON "athlete_domain_barriers" USING btree ("athlete_id","domain","status");
--> statement-breakpoint
CREATE INDEX "athlete_domain_barriers_goal_idx" ON "athlete_domain_barriers" USING btree ("goal_id");
--> statement-breakpoint
CREATE INDEX "athlete_domain_barriers_athlete_visibility_idx" ON "athlete_domain_barriers" USING btree ("athlete_id","visibility");
--> statement-breakpoint
CREATE UNIQUE INDEX "athlete_graph_action_bindings_action_domain_unique" ON "athlete_graph_action_bindings" USING btree ("autopilot_action_id","domain");
--> statement-breakpoint
CREATE INDEX "athlete_graph_action_bindings_athlete_domain_idx" ON "athlete_graph_action_bindings" USING btree ("athlete_id","domain");
--> statement-breakpoint
CREATE INDEX "athlete_graph_action_bindings_goal_idx" ON "athlete_graph_action_bindings" USING btree ("goal_id");
--> statement-breakpoint
CREATE INDEX "athlete_graph_action_bindings_barrier_idx" ON "athlete_graph_action_bindings" USING btree ("barrier_id");
--> statement-breakpoint
CREATE INDEX "athlete_domain_assessment_links_athlete_domain_idx" ON "athlete_domain_assessment_links" USING btree ("athlete_id","domain");
--> statement-breakpoint
CREATE INDEX "athlete_domain_assessment_links_perf_idx" ON "athlete_domain_assessment_links" USING btree ("performance_assessment_id");
--> statement-breakpoint
CREATE INDEX "athlete_domain_assessment_links_report_idx" ON "athlete_domain_assessment_links" USING btree ("assessment_report_id");
--> statement-breakpoint
CREATE INDEX "athlete_domain_trends_athlete_domain_computed_idx" ON "athlete_domain_trends" USING btree ("athlete_id","domain","computed_at");
--> statement-breakpoint
CREATE INDEX "athlete_domain_trends_attr_window_computed_idx" ON "athlete_domain_trends" USING btree ("athlete_id","attribute_definition_id","window","computed_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "athlete_stakeholder_links_active_user_role_unique" ON "athlete_stakeholder_links" USING btree ("athlete_id","user_id","role") WHERE "user_id" IS NOT NULL AND "status" IN ('invited', 'active', 'paused');
--> statement-breakpoint
CREATE INDEX "athlete_stakeholder_links_athlete_status_idx" ON "athlete_stakeholder_links" USING btree ("athlete_id","status");
--> statement-breakpoint
CREATE INDEX "athlete_stakeholder_links_user_status_idx" ON "athlete_stakeholder_links" USING btree ("user_id","status");
--> statement-breakpoint
CREATE INDEX "athlete_stakeholder_links_guardian_idx" ON "athlete_stakeholder_links" USING btree ("guardian_id");
--> statement-breakpoint
CREATE INDEX "athlete_profile_enrichment_athlete_status_due_idx" ON "athlete_profile_enrichment_requests" USING btree ("athlete_id","status","due_at");
--> statement-breakpoint
CREATE INDEX "athlete_profile_enrichment_athlete_domain_idx" ON "athlete_profile_enrichment_requests" USING btree ("athlete_id","domain");
--> statement-breakpoint
CREATE INDEX "athlete_profile_enrichment_attr_idx" ON "athlete_profile_enrichment_requests" USING btree ("attribute_definition_id");
--> statement-breakpoint
CREATE INDEX "athlete_engagement_evidence_athlete_stage_observed_idx" ON "athlete_engagement_evidence" USING btree ("athlete_id","stage_key","observed_at");
--> statement-breakpoint
CREATE INDEX "athlete_engagement_evidence_athlete_visibility_idx" ON "athlete_engagement_evidence" USING btree ("athlete_id","visibility");
--> statement-breakpoint
CREATE INDEX "athlete_engagement_evidence_evidence_idx" ON "athlete_engagement_evidence" USING btree ("evidence_id");
--> statement-breakpoint
CREATE INDEX "athlete_graph_audit_events_athlete_created_idx" ON "athlete_graph_audit_events" USING btree ("athlete_id","created_at");
--> statement-breakpoint
CREATE INDEX "athlete_graph_audit_events_entity_idx" ON "athlete_graph_audit_events" USING btree ("entity_type","entity_id");
--> statement-breakpoint
CREATE INDEX "athlete_graph_audit_events_action_created_idx" ON "athlete_graph_audit_events" USING btree ("action","created_at");
--> statement-breakpoint
INSERT INTO "athlete_graph_attribute_definitions"
  ("id","domain","attribute_key","label","description","value_type","unit","ordinal_labels","is_active","sort_order","default_visibility")
VALUES
  ('a1000001-0001-4000-8000-000000000001','physical_capacity','height_in','Height','Standing height','number','in',NULL,true,10,'support_team'),
  ('a1000001-0001-4000-8000-000000000002','physical_capacity','weight_lb','Weight','Body weight','number','lb',NULL,true,20,'support_team'),
  ('a1000001-0001-4000-8000-000000000003','physical_capacity','vertical_jump_in','Vertical jump','Jump height','number','in',NULL,true,30,'support_team'),
  ('a1000001-0001-4000-8000-000000000004','physical_capacity','forty_yard_s','40-yard time','Sprint time','number','s',NULL,true,40,'support_team'),
  ('a1000001-0001-4000-8000-000000000011','movement_quality','cut_mechanics_note','Cut mechanics note','Non-clinical movement quality note','text',NULL,NULL,true,10,'coach_relevant'),
  ('a1000001-0001-4000-8000-000000000012','movement_quality','deceleration_quality_ordinal','Deceleration quality','1-5 ordinal','ordinal',NULL,'["1","2","3","4","5"]'::jsonb,true,20,'coach_relevant'),
  ('a1000001-0001-4000-8000-000000000021','game_processing','pre_snap_recognition_note','Pre-snap recognition','Play recognition note','text',NULL,NULL,true,10,'coach_relevant'),
  ('a1000001-0001-4000-8000-000000000031','sport_skill_iq','route_tree_coverage_note','Route tree coverage','Route craft note','text',NULL,NULL,true,10,'coach_relevant'),
  ('a1000001-0001-4000-8000-000000000032','sport_skill_iq','hand_technique_ordinal','Hand technique','1-5 ordinal','ordinal',NULL,'["1","2","3","4","5"]'::jsonb,true,20,'coach_relevant'),
  ('a1000001-0001-4000-8000-000000000041','recovery_availability','sleep_hours_avg','Average sleep hours','Sleep organization signal','number','h',NULL,true,10,'support_team'),
  ('a1000001-0001-4000-8000-000000000042','recovery_availability','session_availability_note','Session availability','Readiness-to-train organization note','text',NULL,NULL,true,20,'support_team'),
  ('a1000001-0001-4000-8000-000000000051','mindset_behavior','weekly_habit_adherence_ordinal','Weekly habit adherence','1-5 ordinal','ordinal',NULL,'["1","2","3","4","5"]'::jsonb,true,10,'athlete_and_guardian'),
  ('a1000001-0001-4000-8000-000000000061','academic_life_stability','gpa_band','GPA band','Ordinal band only — not transcript file','ordinal',NULL,'["below_2.5","2.5_2.9","3.0_3.4","3.5_plus"]'::jsonb,true,10,'athlete_and_guardian'),
  ('a1000001-0001-4000-8000-000000000062','academic_life_stability','transcript_status','Transcript status','Request/status text','text',NULL,NULL,true,20,'athlete_and_guardian'),
  ('a1000001-0001-4000-8000-000000000071','opportunity_identity','proof_package_ready','Proof package ready','Boolean readiness flag','boolean',NULL,NULL,true,10,'support_team'),
  ('a1000001-0001-4000-8000-000000000072','opportunity_identity','passport_publish_ready','Passport publish ready','Boolean readiness flag','boolean',NULL,NULL,true,20,'share_safe_passport');
--> statement-breakpoint
INSERT INTO "athlete_graph_audit_events"
  ("athlete_id","actor_label","action","entity_type","entity_id","summary","metadata")
VALUES
  (NULL,'migration:0015-athlete-graph-progressive','seed_import','athlete_graph_attribute_definitions','catalog','Seeded football-first attribute catalog for eight domains','{"demo":false,"catalog_only":true}'::jsonb);
