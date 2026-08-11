# Athlete Graph migration rollback

**Applies to:** `0015_athlete_graph_progressive`  
**Do not run against production without an explicit ops plan and backup.**

## What this migration added

- Enums: `athlete_graph_domain`, `athlete_data_visibility`, `observation_source`, `observation_value_type`, `evidence_kind`, `domain_goal_status`, `domain_barrier_status`, `enrichment_request_status`, `stakeholder_role`, `stakeholder_link_status`, `trend_direction`, `trend_window`, `graph_audit_action`
- Progressive tables listed below + football-first **attribute catalog** seed rows
- One catalog `seed_import` audit row (`actor_label = migration:0015-athlete-graph-progressive`)

## What this migration did **not** change

- `athletes`, `athlete_profiles`, `athlete_graph_snapshots`
- `autopilot_actions` / `autopilot_plans`
- Passport / recruiting-board / GTM / pilot / demo session tables
- `athlete_profiles.goals` jsonb

## Rollback SQL (drop additive objects only)

Run only on disposable/dev DBs after stopping writers to progressive tables:

```sql
DROP TABLE IF EXISTS "athlete_graph_audit_events" CASCADE;
DROP TABLE IF EXISTS "athlete_engagement_evidence" CASCADE;
DROP TABLE IF EXISTS "athlete_profile_enrichment_requests" CASCADE;
DROP TABLE IF EXISTS "athlete_stakeholder_links" CASCADE;
DROP TABLE IF EXISTS "athlete_domain_trends" CASCADE;
DROP TABLE IF EXISTS "athlete_domain_assessment_links" CASCADE;
DROP TABLE IF EXISTS "athlete_graph_action_bindings" CASCADE;
DROP TABLE IF EXISTS "athlete_domain_barriers" CASCADE;
DROP TABLE IF EXISTS "athlete_domain_goals" CASCADE;
DROP TABLE IF EXISTS "athlete_observations" CASCADE;
DROP TABLE IF EXISTS "athlete_graph_evidence" CASCADE;
DROP TABLE IF EXISTS "athlete_graph_attribute_definitions" CASCADE;

DROP TYPE IF EXISTS "public"."graph_audit_action";
DROP TYPE IF EXISTS "public"."trend_window";
DROP TYPE IF EXISTS "public"."trend_direction";
DROP TYPE IF EXISTS "public"."stakeholder_link_status";
DROP TYPE IF EXISTS "public"."stakeholder_role";
DROP TYPE IF EXISTS "public"."enrichment_request_status";
DROP TYPE IF EXISTS "public"."domain_barrier_status";
DROP TYPE IF EXISTS "public"."domain_goal_status";
DROP TYPE IF EXISTS "public"."evidence_kind";
DROP TYPE IF EXISTS "public"."observation_value_type";
DROP TYPE IF EXISTS "public"."observation_source";
DROP TYPE IF EXISTS "public"."athlete_data_visibility";
DROP TYPE IF EXISTS "public"."athlete_graph_domain";
```

Then remove the journal entry for `0015_athlete_graph_progressive` via git revert of the implementation commit (preferred) rather than hand-editing production journals.

## Demo fixture cleanup

Demo progressive rows are labeled `metadata.demo = true` / `source_system = demo_seed`.  
Demo seed is blocked in `APP_ENV=production` unless `ALLOW_DEMO_GRAPH_SEED=1` on a disposable DB.

## Data loss

Rollback discards progressive observations, barriers, trends, engagement, stakeholder links, enrichment requests, graph evidence, and graph audit events. Existing Command Center assembly continues using pre-progressive tables.
