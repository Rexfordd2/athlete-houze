# Athlete Houze — Controlled Private Football Pilot Readiness

**Classification:** Isolated Cloudflare preview + Render recruiting engine — **not** production.  
**Review date:** 2026-07-19  
**Runtime SHA:** `df8bdcf`  
**BUILD_ID:** `TwPLapQfdB7Ufi2AlKEDe`  
**This document never contains secrets, connection strings, or private athlete information.**

Related:

- Preview environment: `docs/FOOTBALL_BETA_PREVIEW_ENVIRONMENT.md`
- Operations: `docs/FOOTBALL_BETA_OPERATIONS_RUNBOOK.md`
- Recruiting Board private-beta runbook: `docs/recruiting-board-private-beta-runbook.md`
- Rollback: `docs/FOOTBALL_BETA_ROLLBACK.md`
- Engine service: `services/recruiting-engine/README.md`
- Safety: `docs/SAFETY_AND_TRUST_RULES.md`
- Legal queue: `docs/LEGAL_REVIEW_QUEUE.md`
- **First-invite package (adults-only):** `docs/pilot/`

---

## First cohort decision (founder)

| Rule | Status |
|------|--------|
| Cohort type | **Adults only (18+)** who can complete the adult legal flow personally |
| Minors | **Do not invite** in this first cohort |
| Youth / guardian pilot | **Not activated** and **not advertised** |
| “Before youth beta” legal-review items | Remain **open** (`docs/LEGAL_REVIEW_QUEUE.md`) |
| Legal approval claim | This is **not** counsel approval for youth participation |

---

## Preview surfaces (invite-only)

| Item | Value |
|------|--------|
| Preview Worker | `athlete-houze-football-beta-preview` |
| Preview URL | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev` |
| Participant entry | `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev/football` |
| Who may receive the URL | Named **adult** invitees only (private invite list) |
| Production Worker | `athlete-houze` — **do not deploy** during this pilot |
| Apex DNS | Unchanged; do not point production DNS at preview |
| Recruiting engine | `athlete-houze-recruiting-engine-preview` (`srv-d9e2bq77f7vs739mrs9g`) |
| Engine health | `GET https://athlete-houze-recruiting-engine-preview.onrender.com/healthz` |
| Engine plan | Render Starter, **one** instance, 1 GB disk at `/var/data` |
| Job durability | Disk-backed durable store under `RECRUITING_ENGINE_DATA_DIR` (preview: `/var/data`) — **not** multi-replica Postgres queue |

---

## Verified evidence (sanitized)

Runtime for all final successful journeys: tip / Worker source `df8bdcf`, BUILD_ID `TwPLapQfdB7Ufi2AlKEDe`.

| Test | Result | Key evidence (aggregate only) |
|------|--------|-------------------------------|
| User A Pass 1 | Complete | Independent ownership graph; one engine job; completed; Best 25 = 25; additional = 74; drafts = 15; durability + sign-out lockout; no Error 1102 / unexpected 5xx |
| User A Pass 2 | Complete | Same outcome; distinct from Pass 1; Pass 1 unchanged |
| User A Pass 3 | Complete | Same outcome; one controlled Render restart after job-id persistence; Branch B completed-before-restart; Pass 1–2 unchanged |
| User B denial | Complete | New identity; private routes/APIs denied (404 concealment); claim theft denied; mutations denied; tampering denied; User A graphs unchanged |

Earlier failed harness iterations are **not** evidence. Only the last successful run of each journey counts.

---

## Recommended pilot capacity (conservative; not load-tested)

| Limit | Recommendation | Basis |
|-------|----------------|-------|
| Initial invited athletes | **3–5** | Matches private-beta runbook; single engine replica; manual support |
| Simultaneous active testers | **1–2** building at once | Sequential Node/Python engine jobs on one Starter instance |
| New builds per hour | **≤ 4** | Avoid stacking; leave headroom for retries |
| Invite cadence | **1–2 invites / day** for first week | Manual verification + support |
| Support email | **help@athletehouze.com** | Technical problems, incorrect contacts, access, privacy/security, feedback |
| Support-response target | **Same business day** for blockers; **24h** for non-blockers | Founder/operator-led |

Do not claim higher concurrency without a measured load test.

---

## Participant instructions

Canonical athlete-facing copy: **`docs/pilot/ATHLETE_HOUZE_FOOTBALL_PRIVATE_PILOT.md`**.  
Invitation SMS/email: **`docs/pilot/INVITATION_COPY.md`**.  
Support: **help@athletehouze.com**.

Operator paste summary (adults only):

1. You are joining an **invite-only, adults-only** football recruiting pilot — not a public launch and not a youth pilot.
2. Use only the preview `/football` URL you were given. Do not forward it or share it publicly.
3. Complete the free football game plan, sign in when asked, acknowledge Privacy/Terms, then Save Board once.
4. When your board finishes, **open every source link** and verify it before any outreach.
5. Drafts are **copy-only**. Athlete Houze **never** sends email or SMS for you.
6. Nothing in the product promises admission, scholarships, roster spots, or replies.
7. If a page fails temporarily, wait briefly and retry once — do not create duplicate accounts. If something still looks wrong, email **help@athletehouze.com** with the time and what you clicked — do not paste passwords or session cookies.
8. Sign out when finished on a shared device.

---

## Pause / stop procedures (no schema wipe)

| Goal | Action |
|------|--------|
| Pause new invites | Stop sending the preview URL; update invite list |
| Hide Recruiting Board discovery | Set kill switches / remove nav per `docs/FOOTBALL_BETA_ROLLBACK.md` and redeploy **preview only** if needed |
| Stop new builds | Preview Worker: `ENABLE_RECRUITING_BOARD_BUILDS=false` (or unset engine URL/token). Existing sessions remain in Postgres |
| Preserve data | Do **not** drop `recruiting_board_*` or wipe Render `/var/data` |
| Restart Render engine | `render restart srv-d9e2bq77f7vs739mrs9g --confirm` then confirm five consecutive `/healthz` 200s |
| Verify preview health | `GET …/api/healthz` → 200; `appMode=preview` |
| Confirm production unchanged | Production Worker remains `athlete-houze`; do not run `deploy:sites` |

---

## Operational incident responses

| Incident | Response |
|----------|----------|
| Render unavailable | Pause builds; check Render dashboard; restart once; confirm `/healthz`; do not scale replicas |
| Cloudflare Worker unavailable / Error 1102 | Classify precise Error 1102 vs generic error; retry later; avoid stacking cold dashboard SSR; escalate if sustained |
| Clerk unavailable | Sign-in/claim blocked; pause invites; do not invent workarounds |
| Neon unavailable | Persistence/claim/board fail closed; pause; restore DB connectivity; do not switch to json store |
| Engine job failed | Athlete-safe public error + Retry when offered; one logical idempotency key; record redacted outcome |
| Target persistence failed | Do not invent schools; check session status; escalate with session prefix only |
| Athlete sees an error | Capture time + surface; no secrets; check healthz endpoints |
| Duplicate claim attempt | Expected safe deny / already-owned handoff; no second graph |
| Suspected unauthorized access | Revoke Clerk sessions if needed; preserve audit rows; do not delete evidence |
| Secret exposure | Rotate Render + Worker engine tokens together; never commit `.env*` |
| Incorrect recruiting contact | Mark unusable / skip; manual verification rule; never auto-correct with invented data |
| Under-18 request | Do **not** invite; do **not** instruct bypass of age/guardian questions; leave youth legal items open |

### Operator package index

| Artifact | Path |
|----------|------|
| Per-invite checklist | `docs/pilot/OPERATOR_FIRST_INVITE_CHECKLIST.md` |
| Invite tracker template | `docs/pilot/INVITE_TRACKER_TEMPLATE.md` |
| Incident template | `docs/pilot/INCIDENT_TEMPLATE.md` |
| Feedback template | `docs/pilot/FEEDBACK_TEMPLATE.md` |
| Invitation copy | `docs/pilot/INVITATION_COPY.md` |
| Pause / stop builds / rollback | This section + `docs/FOOTBALL_BETA_ROLLBACK.md` + `docs/recruiting-board-private-beta-runbook.md` |

---

## Known limitations (disclose to invitees)

- Preview Worker cold paths can still hit Cloudflare CPU limits under pressure; wait and retry is acceptable ops guidance.
- Engine is **one** Starter instance — builds are sequential.
- Disk durability covers job metadata/results on that instance; it is **not** a multi-region durable queue for public scale.
- Contact data requires **human verification** before outreach.
- Formal DSAR SLAs and retention schedules remain counsel-owned (`docs/LEGAL_REVIEW_QUEUE.md`).
- Historical empty-DB migrate failure at migration `0003` blocks clean rebuilds / production migration — existing preview DB remains usable.

---

## Controlled private-pilot verdict (this review)

See the readiness review report delivered with this document for the formal dual verdicts. This file is the operator runbook attachment for invite-only preview use.
