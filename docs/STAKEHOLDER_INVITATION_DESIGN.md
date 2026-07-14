# Stakeholder Invitation Design

**Status:** Technical design only — **not applied**  
**Phase:** Football beta Phase 8 — Parent / coach / trainer / operator collaboration  
**Related:** [`SUPPORT_TEAM_PERMISSIONS.md`](./SUPPORT_TEAM_PERMISSIONS.md), [`STAKEHOLDER_CHECKIN_RULES.md`](./STAKEHOLDER_CHECKIN_RULES.md), [`ATHLETE_GRAPH_DATA_MODEL.md`](./ATHLETE_GRAPH_DATA_MODEL.md), [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md)  
**Authority:** [`FOOTBALL_BETA_DEVELOPMENT_RULES.md`](./FOOTBALL_BETA_DEVELOPMENT_RULES.md), [`SAFETY_AND_TRUST_RULES.md`](./SAFETY_AND_TRUST_RULES.md)

Defines how support-team relationships are **invited, delivered, accepted, expired, and revoked** without replacing authentication.

---

## 1. Current behavior

| Concern | Today |
|---------|-------|
| Stakeholder links | Table `athlete_stakeholder_links` exists (`invited` \| `active` \| `paused` \| `revoked`) with scope JSON; product invite UX **not** shipped |
| Guardians | `guardians` rows in seed; no invitation token |
| Share tokens | Passport `passport_share_links.share_token` via `randomBytes` — **pattern to reuse**, not conflate |
| Email | Resend used optionally for **investor lead** notifications only (`RESEND_API_KEY` + `INVESTOR_NOTIFICATION_EMAIL`). Not a tested stakeholder invitation mailer |
| Phase 8a | Printable support-team review — explicitly excludes invitations |

### Design stance on auth

Invitations create a **relationship + capability grant**. Binding an invite to a logged-in user may use whatever **existing** (or later additive) session identity is already available. This design **must not**:

- Replace the auth stack  
- Require OAuth/password product as a blocker for shipping **copyable secure links**  
- Claim that multi-tenant HTTP auth is already enforced while loaders still use `DEMO_ATHLETE_ID`

---

## 2. Invitation object model

Prefer an additive side table so secrets never sit in `athlete_stakeholder_links.metadata`.

### Proposed: `athlete_stakeholder_invitations`

| Column | Type | Notes |
|--------|------|-------|
| `id` | uuid PK | |
| `stakeholder_link_id` | uuid FK → `athlete_stakeholder_links.id` | One link may have sequential invites |
| `athlete_id` | uuid FK → `athletes.id` | Denormalized for audit/query |
| `role` | `stakeholder_role` | Must match link role |
| `token_hash` | text | SHA-256 (or stronger) of raw token; **never** store raw token |
| `token_prefix` | text | Optional short prefix for support display (e.g. first 6 chars) |
| `status` | enum | `pending` \| `accepted` \| `expired` \| `revoked` \| `superseded` |
| `delivery_channel` | enum | `copy_link` \| `email` \| `operator_hand_off` |
| `delivery_status` | enum | `link_ready` \| `email_queued` \| `email_sent` \| `email_failed` \| `not_applicable` |
| `delivery_detail` | text | Human-safe; e.g. provider message id **or** failure class — no raw PII dumps |
| `invited_email_ciphertext_or_omitted` | — | **Do not** store invitee email in plaintext in beta unless encryption + retention policy exists; prefer omit and rely on out-of-band sharing of the link |
| `expires_at` | timestamptz | Required for `pending` |
| `accepted_at` | timestamptz | |
| `accepted_user_id` | uuid FK → users | When bound |
| `created_by_user_id` | uuid FK | Athlete / operator / guardian actor |
| `created_by_label` | text | Fallback for demo |
| `revoked_at` | timestamptz | |
| `metadata` | jsonb | `{"youthPath":true}` etc.; no secrets |
| `created_at` / `updated_at` | timestamptz | |

**Indexes:** unique on `token_hash`; `(stakeholder_link_id, status)`; `(athlete_id, status, expires_at)`.

### Relationship to link status

| Invitation status | Link status expectation |
|-------------------|-------------------------|
| `pending` | `invited` |
| `accepted` | `active` (`activated_at` set, `user_id` set when known) |
| `expired` | remain `invited` until cleanup job sets link `revoked` **or** new invite supersedes |
| `revoked` / `superseded` | link `revoked` or replaced by new pending invite |

Only **one** `pending` invitation per link at a time. Issuing a new invite marks prior pending as `superseded` and rotates the token.

---

## 3. Token behavior

Mirror passport share-link hygiene; tighten storage.

| Rule | Detail |
|------|--------|
| Generation | Cryptographically secure random (≥ 32 bytes), URL-safe encoding |
| Storage | Persist **hash only**; return raw token once to creator UI |
| Lookup | Hash presented token; constant-time compare |
| Accept | On success: set invitation `accepted`, link `active`, bind `user_id` if session identity exists; invalidate token (status terminal) |
| Single-use | Accept consumes token; further use → not found / revoked |
| Fail closed | Unknown, expired, revoked, superseded, wrong athlete context → same opaque failure to client |
| Logging | Audit `invite_issued` / `invite_accepted` / `invite_expired` without raw token |

**Do not** reuse `passport_share_links` for stakeholder ACL. Passport tokens grant **share-safe projections only**; stakeholder tokens grant relationship activation under permission ceilings in [`SUPPORT_TEAM_PERMISSIONS.md`](./SUPPORT_TEAM_PERMISSIONS.md).

### Accept surface (future)

Additive route such as `/invite/[token]` (exact path TBD) that:

1. Validates token + expiry + link status  
2. Shows role, athlete **display name only**, and scope summary in plain language  
3. Requires explicit accept action  
4. Does **not** display private graph data before accept  
5. For youth coach/trainer invites, show guardian awareness copy

Until session binding exists, accept may activate the link and show “link ready — account bind later,” still without widening scopes.

---

## 4. Invitation delivery (truthfulness mandatory)

### Default channel: secure copyable link

Primary beta delivery:

1. Athlete (or authorized operator) creates invite → link + relationship row status `invited`.  
2. UI shows **Copy invite link** and expiry time.  
3. `delivery_channel = copy_link`, `delivery_status = link_ready`.  
4. Creator shares out-of-band (text/email of their own). Athlete Houze does **not** claim it sent that message.

UI copy (required tone):

> Invite link ready. Copy and share it yourself. Athlete Houze has not emailed this invite.

### Email channel (conditional)

Use existing Resend **only if all** are true:

| Gate | Requirement |
|------|-------------|
| Implemented | Dedicated invitation email sender module (not investor-lead action reuse without tests) |
| Configured | `RESEND_API_KEY` + verified `RESEND_FROM_EMAIL` (or env equivalent) present |
| Tested | Automated tests cover success, missing key, provider failure; smoke test on staging |
| Honest API | Server returns distinct results: `email_sent` vs `email_failed` vs `link_only` |

If any gate fails → **fall back to copyable link**. Do **not**:

- Show “Invite emailed” when Resend was skipped  
- Swallow provider errors as success  
- Introduce SendGrid/Twilio/SMS for invitations in this design  
- Auto-send recruiting or coach outreach under invitation flows  

Investor lead Resend usage is **not** proof that invitation email is production-ready.

### Delivery status contract (API / UI)

| `delivery_status` | Safe user-facing meaning |
|-------------------|--------------------------|
| `link_ready` | Link created; no email claimed |
| `email_sent` | Provider accepted send (store provider id in `delivery_detail` if available) |
| `email_failed` | Attempted and failed; show link fallback |
| `email_queued` | Only if a real durable queue exists; otherwise avoid |
| `not_applicable` | Operator hand-off / demo |

---

## 5. Who may invite whom

| Actor | May invite | Notes |
|-------|------------|-------|
| Athlete | guardian, coach, trainer | Primary path |
| Guardian (active) | coach, trainer on youth path | Optional assist; athlete remains relationship owner for recruiting |
| Operator | any role for linked athlete | Audited; preferred for support tickets |
| Coach / trainer | — | **Cannot** invite others onto the athlete graph |

Youth: inviting coach/trainer should surface guardian notification **via truthful channel** (copyable notice for guardian link or in-app when guardian active). Progressive trigger `guardian_invited_incomplete` may fire when guardian invite stays `pending` > 7 days ([`PROGRESSIVE_PROFILE_RULES.md`](./PROGRESSIVE_PROFILE_RULES.md)).

---

## 6. Expiration

| Parameter | Default (design) | Notes |
|-----------|------------------|-------|
| Guardian invite TTL | 14 days | Youth paths may use 7 days |
| Coach / trainer invite TTL | 7 days | Narrow time box |
| Operator invite TTL | 48 hours | Heightened sensitivity |
| Clock | `expires_at` UTC | Compare server time only |

Behavior:

1. Accept after `expires_at` → fail closed; mark invitation `expired`.  
2. Background/job or lazy on read: if `pending` and past expiry → `expired`; optionally set link `revoked` if no other pending invite.  
3. Expiry **does not** delete audit history.  
4. Athlete may re-issue; supersedes old pending token.

Passport share `expiresAt` is independent.

---

## 7. Revocation

| Actor | Can revoke |
|-------|------------|
| Athlete | Any non-terminal invite + set link `revoked` (operator links: request or policy-limited) |
| Guardian | Coach/trainer invites and active coach/trainer links on youth athlete |
| Operator | Any invite/link with reason code |
| System | Expiry path |

Revocation steps:

1. Set invitation status `revoked` (all pending for link).  
2. Set link `status = revoked`, `revoked_at = now()`.  
3. Write audit (`invite` revoke + link update).  
4. Subsequent token accept fails.  
5. Do **not** hard-delete rows (align with graph soft lifecycle).

Paused links: invitations should not remain redeemable; pause either blocks accept or auto-revokes pending tokens (prefer: **block accept** while `paused`, athlete must unpause or re-invite).

---

## 8. Role change

Do **not** treat role as a free mutable label.

### Preferred path (least privilege)

1. Revoke current link + pending invites.  
2. Create new link with new role + default scopes.  
3. Issue new invitation.  
4. Audit both revoke and create with `role_change` reason referencing prior `link_id`.

### In-place path (only when needed)

Allowed when converting `other` → specific role or correcting mis-tagged inactive invite **before accept**:

1. Require actor permission (athlete or operator).  
2. Reset `can_read_scopes` / `can_write_scopes` to **new role defaults** (drop prior widenings).  
3. Rotate invitation token if pending.  
4. Audit `role_change` with before/after role + scopes.

Never quietly promote coach → guardian or trainer → operator.

---

## 9. Audit record (invitation-specific)

Emit to `athlete_graph_audit_events` (extend enum as needed):

| Event | Summary content |
|-------|-----------------|
| `invite_issued` | role, channel, expiry, delivery_status, link id |
| `invite_accepted` | accepter user id/label, role |
| `invite_expired` | link id |
| Revoke / supersede | who + reason code |
| `role_change` | before/after |
| `operator_access` | if operator opens invite admin tooling for athlete |

Redact: raw tokens, invitee emails if ever collected, phone numbers.

---

## 10. Alignment with Graph visibility & Journey

On accept:

1. Scopes seeded per [`SUPPORT_TEAM_PERMISSIONS.md`](./SUPPORT_TEAM_PERMISSIONS.md) §6.  
2. Guardian accept should link/create `guardians` row when relationship string known.  
3. Journey check-ins start receiving `actionOwner` candidates for that role ([`STAKEHOLDER_CHECKIN_RULES.md`](./STAKEHOLDER_CHECKIN_RULES.md)).  
4. Support-team review sheet remains scrubbed; invitation does not automatically email the printable sheet.

---

## 11. Migration and rollback plan

### Migration (additive; after `0015`)

Proposed tag: `0016_stakeholder_invitations` (optionally combined with permission enum extensions from permissions doc).

| Order | Change |
|-------|--------|
| 1 | Create enums: `stakeholder_invitation_status`, `stakeholder_delivery_channel`, `stakeholder_delivery_status` |
| 2 | Create `athlete_stakeholder_invitations` + indexes + FKs (`ON DELETE no action`) |
| 3 | Optional: add `expires_at` on links for convenience denormalization — **or** keep expiry only on invitations |
| 4 | Optional: extend `graph_audit_action` with invite/role/operator values |
| 5 | No auth table changes; no Resend schema |

**Backfill:** none. Demo seed may create a disposable guardian invite **only** when `SEED_ATHLETE_GRAPH` / demo flags allow; never production.

**Public contract:** none until invite accept route is explicitly shipped; design is additive.

### Rollback

```sql
-- Only after stopping invitation writers; disposable/dev preferred
DROP TABLE IF EXISTS "athlete_stakeholder_invitations" CASCADE;
DROP TYPE IF EXISTS "public"."stakeholder_invitation_status";
DROP TYPE IF EXISTS "public"."stakeholder_delivery_channel";
DROP TYPE IF EXISTS "public"."stakeholder_delivery_status";
-- If graph_audit_action values were added, prefer revert migration commit;
-- Postgres enum value removal is awkward — avoid shipping unused values to prod early.
```

Also:

1. Feature-flag off invite create/accept routes.  
2. Leave `athlete_stakeholder_links` intact (Graph `0015` object).  
3. `git revert` implementation commit preferred.  
4. Confirm UI never claims email send after rollback.

### Stop conditions

Stop and report if: invitation email is requested as mandatory without Resend tests; auth replacement is demanded to “make invites work”; production migrate risk unclear; token must be stored reversible for “resend email” convenience.

---

## 12. Explicit non-goals

- SMS / push invitation delivery  
- Bulk invite CSV import  
- Scraping parent emails into invite rows  
- Treating passport share links as stakeholder auth  
- Auto-messaging coaches when athlete creates a board  
- Declaring invitation email “live” because investor leads use Resend  

---

## 13. Implementation extension points (future code — not this pass)

| Concern | Nearest safe extension |
|---------|------------------------|
| Token helpers | New `src/lib/support-team/` (or `stakeholder/`) alongside graph visibility filters |
| Create invite | Server action gated like other mutations (`ENABLE_DEMO_MUTATIONS` / future session) |
| Accept | Additive page + hash lookup repository |
| Email | Optional adapter behind interface; default `CopyLinkDelivery` |
| Tests | Token expiry, revoke, supersede, delivery honesty, role ceilings |

No football-contact-engine or recruiting-board package contract changes.
