# Support Team Permission Model

**Status:** Technical design only — **not applied**  
**Phase:** Football beta Phase 8 — Parent / coach / trainer / operator collaboration  
**Related:** [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md), [`ATHLETE_GRAPH_DATA_MODEL.md`](./ATHLETE_GRAPH_DATA_MODEL.md), [`STAKEHOLDER_INVITATION_DESIGN.md`](./STAKEHOLDER_INVITATION_DESIGN.md), [`STAKEHOLDER_CHECKIN_RULES.md`](./STAKEHOLDER_CHECKIN_RULES.md), [`JOURNEY_RECRUITING_DECISION_RULES.md`](./JOURNEY_RECRUITING_DECISION_RULES.md)  
**Authority:** [`FOOTBALL_BETA_DEVELOPMENT_RULES.md`](./FOOTBALL_BETA_DEVELOPMENT_RULES.md), [`SAFETY_AND_TRUST_RULES.md`](./SAFETY_AND_TRUST_RULES.md)

This document defines the **additive** support-team permission model. It does **not** replace authentication, routing, ORM, or existing Recruiting Board / Passport contracts.

---

## 1. Current behavior (as of design)

| Layer | Behavior today |
|-------|----------------|
| App identity | Dashboard / Journey / Graph loaders use `DEMO_ATHLETE_ID` (env constant). Coarse `users.role` (`athlete` \| `guardian` \| `admin`) exists in schema but is **not** HTTP-enforced for progressive graph or support-team UIs. |
| Service auth | Recruiting engine uses Bearer token equality (`services/recruiting-engine/src/auth.ts`) — unrelated to stakeholder ACL. |
| Visibility | Pure helpers in `src/lib/athlete-graph/visibility.ts` + matrix in `ATHLETE_DATA_VISIBILITY_MATRIX.md`. Deny-by-default scope allowlists. |
| Relationship storage | `guardians` (legacy athlete↔guardian edge) + additive `athlete_stakeholder_links` (Phase 4 schema; little/no product wiring yet). |
| Collaboration UX | Phase 8a read-only printable support-team review sheet — **no** parent accounts, invitations, or messaging. |
| Email | Optional Resend path exists only for **investor lead** notifications (`submit-investor-lead`). Not a tested product invitation mailer. |

### Non-refactoring constraints

- **Preserve** current authentication approach (demo/env/flag patterns and any future additive session binding).
- **Do not** replace auth stacks, introduce a new RBAC framework, or silently widen public contracts.
- Permission filters, stakeholder tables, and audit writers are **allowed**.

---

## 2. Product roles ↔ schema mapping

Product language uses five collaboration roles. Schema mapping is deliberate so we do **not** rename working enums.

| Product role | Permission principal | Stored as | Notes |
|--------------|----------------------|-----------|-------|
| **athlete** | Self principal over own `athletes.id` | `users.role = athlete` + `athletes.user_id` | Not a `stakeholder_role` value. Owns recruiting actions, proof, schools, drafts, reflections. |
| **parent_or_guardian** | Linked guardian | `stakeholder_role = guardian` (+ optional `guardians` row via `guardian_id`) | Product copy may say “parent”; DB/role key stays `guardian`. |
| **coach** | Linked coach | `stakeholder_role = coach` | Narrow verification / `coach_relevant` by default. |
| **trainer_or_specialist** | Linked trainer | `stakeholder_role = trainer` | Domain-relevant support scopes; no recruiting/academic writes without grant. |
| **Athlete Houze operator** | Linked or admin operator | `stakeholder_role = operator` and/or `users.role = admin` | Manual review + audited break-glass. |

`stakeholder_role.other` remains available for explicit per-link scope grants only; it is **not** a default product role for beta.

### Identity vs relationship

- **`users.role`** = coarse identity hint (athlete / guardian / admin).
- **`athlete_stakeholder_links`** = **per-athlete relationship record** that actually grants visibility and write scopes.
- An operator reading athlete A must have an **active** operator link (or audited break-glass protocol — §10). Holding `users.role = admin` alone must not imply silent access to all athletes in product APIs.

---

## 3. Relationship record

Canonical record: **`athlete_stakeholder_links`** (already in `0015_athlete_graph_progressive`).

| Field | Purpose |
|-------|---------|
| `id` | Relationship id |
| `athlete_id` | Athlete boundary — always required |
| `user_id` | Linked account when known; null while invite pending |
| `guardian_id` | Optional FK to `guardians` when role = guardian |
| `role` | `guardian` \| `coach` \| `trainer` \| `operator` \| `other` |
| `status` | Lifecycle — see §5 |
| `display_label` | Human label before/without account bind |
| `can_read_scopes` | Exact allowlist of `athlete_data_visibility` values |
| `can_write_scopes` | Exact write allowlist |
| `invited_at` / `activated_at` / `revoked_at` | Lifecycle timestamps |
| `metadata` | Non-secret extras (org label, invite channel, check-in prefs) — **never** store raw invite secrets |

### Additive fields expected for invitations / audit (future migration)

Designed in [`STAKEHOLDER_INVITATION_DESIGN.md`](./STAKEHOLDER_INVITATION_DESIGN.md); do not invent them in app code until migration ships:

| Proposed column / table | Purpose |
|-------------------------|---------|
| Invitation token store (hashed) | Accept/revoke without replacing auth |
| `expires_at` on invite | Time-box pending access |
| `authorized_domains` (optional jsonb) | Trainer domain authorization |
| Stakeholder audit actions | Role change, invite, revoke, operator read |

`guardians` is **not** replaced. When a parent activates, prefer: create/link `guardians` row **and** set `athlete_stakeholder_links.guardian_id` with `role = guardian`.

---

## 4. Role capability matrix (least privilege)

Enforcement rule: **deny by default**. Effective scopes = intersection of:

1. Role default allowlist (§4.1–4.5), and  
2. Per-link `can_read_scopes` / `can_write_scopes` (may **narrow**, never silently widen beyond role ceilings unless athlete or operator explicitly grants with audit).

### 4.1 Athlete

| May | Must not |
|-----|----------|
| Manage Autopilot actions, recruiting next actions, proof gaps, school shortlist, outreach **drafts**, Journey reflections, progressive self-observations (non-`operator_only`) | Access other athletes’ graph rows |
| Invite / revoke parent, coach, trainer (with youth rules §9) | Claim auto-send of outreach or invitations |
| Promote visibility toward guardian/support/coach with confirmation | Auto-promote to `share_safe_passport` without approval gate |
| Authorize trainer domain writes (opt-in grants) | Impersonate coach/operator review |
| See own audit summaries if product surfaces them | See raw operator diagnostics (`operator_only`) in athlete UX by default |

### 4.2 Parent / guardian (`parent_or_guardian`)

**Default read:** `athlete_and_guardian`, `support_team`, `coach_relevant`, `share_safe_passport`  
**Default write:** `athlete_and_guardian`, `support_team` (enrichment responses, logistics notes, barrier participation)

| May see | Must not |
|---------|----------|
| Broad progress (Journey Floor/Gap story, weekly next action tone) | Impersonate athlete outreach or send coach emails/SMS |
| Deadlines / `reviewAt` owners, logistics, assigned support labels | Read `athlete_private` or `operator_only` (except documented break-glass) |
| Academic / life-stability barriers and guardian-owner decisions | Edit recruiting target board selection as if athlete identity |
| Support-team discussion sheet (scrubbed) | Collect or paste parent/athlete phone into free-text fields |

### 4.3 Coach

**Default read:** `coach_relevant`, `share_safe_passport`  
**Default write:** `coach_relevant` only  
**Optional:** `support_team` **only** if present in `can_read_scopes` via explicit grant + audit

| May | Must not |
|-----|----------|
| See narrow verification requests (measurables, movement, sport skill, film confirmations) | See unrelated family, financial, recovery detail marked `athlete_and_guardian` / private recovery notes |
| Write coach confirmation observations that feed Journey R5 / Lab claim verification | Change GPA/transcript, family barriers, or recruiting shortlist authority |
| Review `coach_relevant` Lab results | Access passport share tokens raw values or operator audit dumps |

### 4.4 Trainer / specialist (`trainer_or_specialist`)

**Default read:** `support_team`, `coach_relevant`, `share_safe_passport`  
**Default write:** `support_team`, `coach_relevant` **within authorized domains** (default: `physical_capacity`, `movement_quality`, `recovery_availability`, optionally `sport_skill_iq` / `game_processing` if granted)

| May | Must not |
|-----|----------|
| See athlete-authorized relevant Journey domains | Change recruiting targets, outreach drafts, academic observations without authorization |
| Log readiness / organization notes (non-clinical language only) | Issue medical claims or store clinical diagnoses |
| Request athlete/coach review on Floor recovery decisions | Elevate visibility to `share_safe_passport` alone |

Authorization for recruiting/academic writes requires an explicit additive grant on the link (`can_write_scopes` + `metadata.authorized_write_areas` or equivalent) **and** athlete (or guardian-for-minor academic) confirmation — audited.

### 4.5 Athlete Houze operator

**Default read/write:** all `athlete_data_visibility` scopes **for linked athletes only**, always audited.

| May | Must not |
|-----|----------|
| Receive / process manual review queues (`review_events`, passport approval, share-safe promotion) | Perform unrelogged sensitive reads of `athlete_private` / academic barriers |
| Pause / revoke links, reset invitations (with reason codes) | Present demo fixtures as live multi-tenant production access |
| Break-glass read with mandatory `read_sensitive` audit | Auto-send outreach or invitations without product-truthful delivery status |

---

## 5. Status lifecycle

Reuse enum `stakeholder_link_status`:

| Status | Meaning | Access |
|--------|---------|--------|
| `invited` | Relationship created; token may be outstanding | **No** progressive graph reads/writes until activated (invite accept surface only) |
| `active` | Accepted and in good standing | Full effective scopes |
| `paused` | Temporary suspension (athlete/operator) | Same as no access for product APIs; retain row |
| `revoked` | Permanent end of relationship | No access; row retained for history |

Transitions (all audited):

```
(none) → invited → active ⇄ paused → revoked
                ↘ revoked
active → revoked
```

Rules:

- Only `active` links grant graph/Journey/recruiting support-team data-plane access.
- `invited` may resolve invitation token APIs only (§ invitation doc).
- Re-invite after revoke creates a **new** link row (preferred) or explicitly clears `revoked_at` with new invite — never silently resurrect without audit.

---

## 6. Visibility grants

Visibility is **not** a numeric ladder. Grants are exact scope sets on the link, evaluated with `filterByVisibility` / `scopesForAudience` patterns already in code.

### Default grant seeding (on invite create)

| Role | `can_read_scopes` default | `can_write_scopes` default |
|------|---------------------------|----------------------------|
| guardian | `athlete_and_guardian`, `support_team`, `coach_relevant`, `share_safe_passport` | `athlete_and_guardian`, `support_team` |
| coach | `coach_relevant`, `share_safe_passport` | `coach_relevant` |
| trainer | `support_team`, `coach_relevant`, `share_safe_passport` | `support_team`, `coach_relevant` |
| operator | all scopes | all scopes |
| other | `[]` until explicit | `[]` until explicit |

### Grant change rules

1. Athlete may **narrow** any linked role’s scopes at any time.
2. Athlete may **widen** coach toward `support_team` only with confirmation copy explaining family/academic exclusion still holds unless those scopes are added deliberately.
3. Guardian cannot grant themselves `athlete_private`.
4. Coach cannot grant themselves `athlete_and_guardian`.
5. Trainer cannot grant themselves recruiting/academic write areas.
6. Operator widens require second audit reason code (`grant_widen`).
7. Every grant change writes audit (`visibility`-adjacent metadata + `before_json`/`after_json` redacted).

Passport share audiences (`parent` \| `coach` \| … on `passport_share_links`) remain **separate**: they receive only `share_safe_passport` projections — never raw graph via stakeholder link.

---

## 7. Invitation token behavior, expiration, revocation, role change

Summary here; full protocol in [`STAKEHOLDER_INVITATION_DESIGN.md`](./STAKEHOLDER_INVITATION_DESIGN.md).

| Concern | Rule |
|---------|------|
| Token | High-entropy secret; store **hash only**; single-use or rotate on accept |
| Delivery | Secure **copyable link** by default; Resend only if invitation email path is implemented **and** tested; **never** claim email sent when not |
| Expiration | Pending invites expire (`expires_at`); expired ≠ revoked status until job/marks, but token must fail closed |
| Revocation | Athlete, guardian (for coach/trainer they invited on youth path per rules), or operator; sets `status=revoked`, invalidates tokens |
| Role change | Do not silently mutate `role` on an active link. Prefer revoke + new invite with new defaults, **or** explicit `role_change` audited transition that resets scopes to new role defaults then re-applies confirmed grants |

---

## 8. Audit record

Reuse / extend `athlete_graph_audit_events` (append-only). Preferred action vocabulary (additive enum values in a future migration if needed):

| Action | When |
|--------|------|
| `create` | Link / invite created |
| `update` | Metadata / label / pause |
| `visibility_change` | Scope grant changes |
| `read_sensitive` | Operator (or break-glass) reads private/academic-sensitive data |
| `archive` / status revoke | Treated as update with `revoked` + `revoked_at` |
| Proposed: `invite_issued`, `invite_accepted`, `invite_expired`, `role_change`, `operator_access` | Stakeholder-specific clarity |

Audit payload rules:

- Redact phones, emails, DOBs, raw tokens, engine internals (same as graph audit + support-team scrub).
- Always include `athlete_id`, actor, entity_type=`athlete_stakeholder_links`, entity_id, summary.
- Operator access logging is **mandatory** for any read of `athlete_private`, `operator_only`, academic barriers, or export of progressive dump — see §10.

`review_events` remains the approval workflow audit for passport / evidence approval. Prefer writing **both** when an operator approval also changes stakeholder-visible evidence.

---

## 9. Athlete authorization boundaries & guardian requirements

### Athlete boundaries

1. Cross-athlete: `assertSameAthlete` / `authorizedAthleteId` remains absolute — no “team coach sees all athletes” without **per-athlete** links.
2. Draft-only outreach: support roles never gain send capacity; athlete drafts stay athlete-owned.
3. Share-safe promotion still requires existing passport/review gates.
4. Athlete can revoke any non-operator link; operator revoke requires operator or dual-control policy (product: athlete may **request** operator unlink; operator executes with audit).

### Guardian requirements (youth)

Align with progressive `minor_saving_or_sharing_profile` and Journey R4/R8:

| Gate | Requirement |
|------|-------------|
| Youth share / public escalation | Active guardian link **or** acknowledged guardian path (until accounts land); product must not claim guardian “approved” without evidence |
| Academic Floor decisions | Prefer `actionOwner = guardian` when `isYouth` |
| Inviting coach/trainer for minors | Athlete initiates; guardian notified via truthful delivery channel; guardian may revoke coach/trainer |
| Parent cannot impersonate athlete | Outreach drafts, school selection mutations, and reflection authorship remain athlete-attributed |

Adult athletes: guardian links optional; academic may stay athlete-owned.

---

## 10. Operator-access logging

Every operator data-plane access that returns progressive graph, Journey decisions with non-share scopes, enrichment queues, or barriers must:

1. Resolve an actor (`actor_user_id` or `actor_label`).
2. Write `read_sensitive` or `operator_access` audit **before or atomically with** response assembly for sensitive classes.
3. Include reason code in metadata when break-glass (`manual_review`, `support_ticket`, `qa_fixture`, `demo_operator`).
4. Never log raw invitation or passport share tokens.
5. Demo athlete wiring (`DEMO_ATHLETE_ID`) must label audits `demo_operator` / `metadata.demo = true` and must not be presented as multi-tenant production ACL.

Fail closed: if audit writer unavailable for operator sensitive read, deny the read (prefer safety over convenience).

---

## 11. Surface × role enforcement sketch

| Surface | Athlete | Guardian | Coach | Trainer | Operator |
|---------|---------|----------|-------|---------|----------|
| Command Center / full Graph | self scopes | guardian allowlist | coach allowlist | trainer allowlist | all + audit |
| Journey overview | full own decisions filtered for UX | Floor/Gap + guardian owners; hide athlete_private | coach_relevant decisions / verify asks | recovery/physical domains | all + audit |
| Support-team review sheet | author | scrubbed progress | scrubbed verify subset | scrubbed training subset | scrubbed + internal notes in operator UI only |
| Recruiting Board mutations | yes | acknowledge / discuss only | verify requests only | no target/draft mutation | manual review tools only |
| Passport share link | creates via existing flows | may receive parent audience share | coach audience share | rare | operator audience |
| Progressive enrichment | respond | guardian modules | coach_verify modules | domain modules | all |

Missing audience context → treat as `public_anonymous` → **empty** progressive set.

---

## 12. Least-privilege quick reference

1. Status must be `active`.  
2. `athlete_id` must match authorized athlete.  
3. Row `visibility` ∈ link `can_read_scopes`.  
4. Writes require `visibility` ∈ `can_write_scopes` **and** role ceiling.  
5. Trainer domain writes require domain authorization.  
6. Youth academic / share paths require guardian rules.  
7. Operator sensitive reads always audit.  
8. No automated email/SMS/recruiting outbound.  
9. Never claim email delivery without a successful provider send.  
10. Demo ≠ production multi-tenant auth.

---

## 13. Migration and rollback plan

### Migration (additive; future implementation)

**Next migration slot after head `0015_athlete_graph_progressive`:** propose `0016_stakeholder_support_team_permissions` (or split invite vs enum as in invitation doc).

| Step | Change | Risk |
|------|--------|------|
| 1 | Add invitation / token / expiry columns or side table | Additive only |
| 2 | Optionally extend `graph_audit_action` enum with invite/role/operator values | Additive enum values |
| 3 | Optional `authorized_domains` jsonb on links | Nullable/default safe |
| 4 | No changes to `users.role` enum required for beta product roles | Avoid auth replacement |
| 5 | Backfill: none required for empty links; seed demo guardian link only on disposable DB | Prod migrate gated |

**Explicitly out of migration:** auth provider tables, password/session rewrite, renaming `guardian` → `parent_or_guardian` in DB, cascade deletes, engine schema.

Preconditions (stop and report): `DATABASE_URL` unavailable; tests red before change; destructive rewrite requested; auth replacement required; production risk unclear.

### Rollback

1. Flag-off product routes that resolve stakeholder ACL (feature flag).  
2. Stop writers to invitation tables.  
3. Drop **only** additive invitation objects from `0016+` (see invitation doc SQL).  
4. Do **not** drop `athlete_stakeholder_links` if Graph progressive data depends on `0015` — revoke links via status instead.  
5. Prefer `git revert` of the implementation commit over hand-editing production journals.  
6. Auth approach remains unchanged by rollback.

---

## 14. Explicit non-goals

- Replacing authentication or middleware wholesale  
- Parent messaging / chat product  
- Automated invitation email as “done” without tests  
- Expanding support-team printable sheet into accounts by itself  
- Giving coaches family/financial/recovery access by default  
- Presenting fictional engagement or live multi-user ACL while still on `DEMO_ATHLETE_ID`

---

## 15. Cross-references

| Doc | Role |
|-----|------|
| [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md) | Scope meanings and audience allowlists |
| [`STAKEHOLDER_INVITATION_DESIGN.md`](./STAKEHOLDER_INVITATION_DESIGN.md) | Tokens, delivery truthfulness, expiry |
| [`STAKEHOLDER_CHECKIN_RULES.md`](./STAKEHOLDER_CHECKIN_RULES.md) | Journey check-in ownership and cadence |
| [`JOURNEY_RECRUITING_DECISION_RULES.md`](./JOURNEY_RECRUITING_DECISION_RULES.md) | Decision owners and review dates |
| [`PROGRESSIVE_PROFILE_RULES.md`](./PROGRESSIVE_PROFILE_RULES.md) | Youth guardian gates |
