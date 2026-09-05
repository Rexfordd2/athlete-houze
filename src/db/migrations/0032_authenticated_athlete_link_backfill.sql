-- Additive, non-destructive, idempotent backfill for authenticated athlete links.
-- Repairs users who have intake/ownership data but missing active_athlete_id,
-- membership rows, or consent.user_id association.
-- Does not delete athlete records. Does not rewrite football program identity,
-- football program source migrations, or football universe imports.
-- RAISE NOTICE logs counts only — never emails, names, or other PII.
-- Do not run on production without review.

DO $$
DECLARE
  demo_id uuid := '00000000-0000-4000-8000-000000000001';
  users_n int;
  athletes_n int;
  memberships_n int;
  active_links_n int;
  duplicate_memberships_n int;
  unresolved_n int;
BEGIN
  SELECT count(*)::int INTO users_n FROM users;
  SELECT count(*)::int INTO athletes_n FROM athletes;
  SELECT count(*)::int INTO memberships_n
    FROM athlete_user_relationships WHERE status = 'active';
  SELECT count(*)::int INTO active_links_n
    FROM users WHERE active_athlete_id IS NOT NULL;
  SELECT count(*)::int INTO duplicate_memberships_n FROM (
    SELECT user_id, athlete_id, relationship_type
    FROM athlete_user_relationships
    WHERE status = 'active'
    GROUP BY 1, 2, 3
    HAVING count(*) > 1
  ) d;
  SELECT count(*)::int INTO unresolved_n
    FROM users u
    WHERE u.active_athlete_id IS NULL
      AND (
        EXISTS (
          SELECT 1 FROM athletes a
          WHERE a.user_id = u.id AND a.id <> demo_id
        )
        OR EXISTS (
          SELECT 1 FROM recruiting_board_sessions s
          WHERE s.authenticated_owner_user_id = u.id
        )
        OR EXISTS (
          SELECT 1 FROM anonymous_athlete_claims c
          WHERE c.user_id = u.id AND c.status = 'claimed'
        )
      );
  RAISE NOTICE 'backfill_0032_before users=% athletes=% memberships=% active_links=% duplicate_memberships=% unresolved=%',
    users_n, athletes_n, memberships_n, active_links_n, duplicate_memberships_n, unresolved_n;
END $$;--> statement-breakpoint

INSERT INTO athlete_user_relationships (
  athlete_id,
  user_id,
  relationship_type,
  permission_scope,
  status,
  accepted_at,
  created_by_user_id
)
SELECT
  a.id,
  a.user_id,
  'athlete_self',
  '{"read":["athlete_private","athlete_and_guardian","support_team","coach_relevant","share_safe_passport","recruiting_board","outreach_draft","journey","passport_config","support_team_manage","progressive_profile","consent"],"write":["athlete_private","athlete_and_guardian","support_team","coach_relevant","share_safe_passport","recruiting_board","outreach_draft","journey","passport_config","support_team_manage","progressive_profile","consent"]}'::jsonb,
  'active',
  now(),
  a.user_id
FROM athletes a
WHERE a.id <> '00000000-0000-4000-8000-000000000001'
  AND a.user_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM athlete_user_relationships r
    WHERE r.athlete_id = a.id
      AND r.user_id = a.user_id
      AND r.status = 'active'
  );--> statement-breakpoint

INSERT INTO athlete_user_relationships (
  athlete_id,
  user_id,
  relationship_type,
  permission_scope,
  status,
  accepted_at,
  created_by_user_id
)
SELECT
  g.athlete_id,
  g.user_id,
  'guardian',
  '{"read":["athlete_and_guardian","support_team","coach_relevant","share_safe_passport","recruiting_board","journey","progressive_profile","consent"],"write":["athlete_and_guardian","recruiting_board","progressive_profile","consent"]}'::jsonb,
  'active',
  now(),
  g.user_id
FROM guardians g
WHERE g.athlete_id <> '00000000-0000-4000-8000-000000000001'
  AND NOT EXISTS (
    SELECT 1
    FROM athlete_user_relationships r
    WHERE r.athlete_id = g.athlete_id
      AND r.user_id = g.user_id
      AND r.relationship_type = 'guardian'
      AND r.status = 'active'
  );--> statement-breakpoint

INSERT INTO athlete_user_relationships (
  athlete_id,
  user_id,
  relationship_type,
  permission_scope,
  status,
  accepted_at,
  created_by_user_id
)
SELECT
  c.athlete_id,
  c.user_id,
  'athlete_self',
  '{"read":["athlete_private","athlete_and_guardian","support_team","coach_relevant","share_safe_passport","recruiting_board","outreach_draft","journey","passport_config","support_team_manage","progressive_profile","consent"],"write":["athlete_private","athlete_and_guardian","support_team","coach_relevant","share_safe_passport","recruiting_board","outreach_draft","journey","passport_config","support_team_manage","progressive_profile","consent"]}'::jsonb,
  'active',
  now(),
  c.user_id
FROM anonymous_athlete_claims c
WHERE c.status = 'claimed'
  AND c.athlete_id IS NOT NULL
  AND c.user_id IS NOT NULL
  AND c.athlete_id <> '00000000-0000-4000-8000-000000000001'
  AND NOT EXISTS (
    SELECT 1
    FROM athlete_user_relationships r
    WHERE r.athlete_id = c.athlete_id
      AND r.user_id = c.user_id
      AND r.relationship_type IN ('athlete_self', 'guardian')
      AND r.status = 'active'
  );--> statement-breakpoint

UPDATE users u
SET
  active_athlete_id = picked.athlete_id,
  updated_at = now()
FROM (
  SELECT DISTINCT ON (r.user_id)
    r.user_id,
    r.athlete_id
  FROM athlete_user_relationships r
  WHERE r.status = 'active'
    AND r.athlete_id <> '00000000-0000-4000-8000-000000000001'
  ORDER BY
    r.user_id,
    CASE r.relationship_type
      WHEN 'athlete_self' THEN 0
      WHEN 'guardian' THEN 1
      ELSE 2
    END,
    r.accepted_at DESC NULLS LAST,
    r.created_at DESC
) picked
WHERE u.id = picked.user_id
  AND (
    u.active_athlete_id IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM athletes a WHERE a.id = u.active_athlete_id
    )
  );--> statement-breakpoint

UPDATE consent_records
SET document_type = 'privacy'
WHERE document_type IS NULL
  AND policy_version ~* '^privacy-';--> statement-breakpoint

UPDATE consent_records
SET document_type = 'terms'
WHERE document_type IS NULL
  AND policy_version ~* '^terms-';--> statement-breakpoint

UPDATE consent_records c
SET user_id = a.user_id
FROM athletes a
WHERE c.user_id IS NULL
  AND c.athlete_id = a.id
  AND a.user_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM consent_records x
    WHERE x.user_id = a.user_id
      AND x.document_type IS NOT DISTINCT FROM c.document_type
      AND x.policy_version = c.policy_version
  );--> statement-breakpoint

UPDATE consent_records c
SET user_id = s.authenticated_owner_user_id
FROM recruiting_board_sessions s
WHERE c.user_id IS NULL
  AND c.session_id IS NOT NULL
  AND s.authenticated_owner_user_id IS NOT NULL
  AND (c.session_id = s.id::text)
  AND NOT EXISTS (
    SELECT 1
    FROM consent_records x
    WHERE x.user_id = s.authenticated_owner_user_id
      AND x.document_type IS NOT DISTINCT FROM c.document_type
      AND x.policy_version = c.policy_version
  );--> statement-breakpoint

UPDATE athletes a
SET
  position_code = COALESCE(
    a.position_code,
    NULLIF(upper(trim(s.intake_snapshot_json->>'position')), '')
  ),
  home_state = COALESCE(
    a.home_state,
    NULLIF(upper(trim(s.intake_snapshot_json->'statesRegions'->>0)), '')
  )
FROM recruiting_board_sessions s
WHERE (a.position_code IS NULL OR a.home_state IS NULL)
  AND s.athlete_id = a.id::text
  AND s.intake_snapshot_json IS NOT NULL;--> statement-breakpoint

DO $$
DECLARE
  demo_id uuid := '00000000-0000-4000-8000-000000000001';
  users_n int;
  athletes_n int;
  memberships_n int;
  active_links_n int;
  duplicate_memberships_n int;
  unresolved_n int;
BEGIN
  SELECT count(*)::int INTO users_n FROM users;
  SELECT count(*)::int INTO athletes_n FROM athletes;
  SELECT count(*)::int INTO memberships_n
    FROM athlete_user_relationships WHERE status = 'active';
  SELECT count(*)::int INTO active_links_n
    FROM users WHERE active_athlete_id IS NOT NULL;
  SELECT count(*)::int INTO duplicate_memberships_n FROM (
    SELECT user_id, athlete_id, relationship_type
    FROM athlete_user_relationships
    WHERE status = 'active'
    GROUP BY 1, 2, 3
    HAVING count(*) > 1
  ) d;
  SELECT count(*)::int INTO unresolved_n
    FROM users u
    WHERE u.active_athlete_id IS NULL
      AND (
        EXISTS (
          SELECT 1 FROM athletes a
          WHERE a.user_id = u.id AND a.id <> demo_id
        )
        OR EXISTS (
          SELECT 1 FROM recruiting_board_sessions s
          WHERE s.authenticated_owner_user_id = u.id
        )
        OR EXISTS (
          SELECT 1 FROM anonymous_athlete_claims c
          WHERE c.user_id = u.id AND c.status = 'claimed'
        )
      );
  RAISE NOTICE 'backfill_0032_after users=% athletes=% memberships=% active_links=% duplicate_memberships=% unresolved=%',
    users_n, athletes_n, memberships_n, active_links_n, duplicate_memberships_n, unresolved_n;
END $$;
