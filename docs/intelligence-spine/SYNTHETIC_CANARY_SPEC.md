# Synthetic dual-source canary specification

**Prepared:** 2026-08-06
**Status:** Specification only. **No canary has been executed.**

This document defines the test that will prove Vanta and NIL Roster resolve to one
canonical Athlete Houze athlete. It is preparation, not evidence.

> **Never use a real athlete or a minor.** Every identifier below is a synthetic
> placeholder. The canary athlete is created for testing and deleted afterwards.

## Preconditions

1. Migrations `0015`-`0020` applied and verified.
2. `APP_REPORT_TOKEN` set on the production Worker.
3. Clerk production configuration present and the sanitized commit deployed.
4. Vanta and NIL Roster senders deployed with their real source transactions wired.

A direct `curl` to `/api/app-reports` does **not** satisfy this specification. The report
must originate from each application's own send path.

---

## 1. Canary identifiers

| Role | Placeholder value |
|------|-------------------|
| Athlete Houze canonical UUID | `00000000-0000-4000-8000-00000000ca11` |
| Athlete display name | `Canary Testathlete` (synthetic) |
| Graduation year | `2099` (never a real cohort) |
| Vanta external athlete ID | `vanta-canary-0001` |
| NIL Roster external athlete ID | `nil-canary-0001` |
| Vanta event ID | `vanta-evt-canary-0001` |
| NIL Roster event ID | `nil-evt-canary-0001` |
| Vanta idempotency key | `vanta:canary:0001` |
| NIL Roster idempotency key | `nil_roster:canary:0001` |
| Source environment | `production` |

Both external IDs are pre-linked to the same canonical UUID in
`athlete_external_identities` with `linked_by = 'operator_canary'`. Pre-linking is what
makes this a test of **resolution**, not of auto-linking.

---

## 2. Sequence

| Step | Action | Expected |
|------|--------|----------|
| 1 | Create the canary athlete row | Canonical UUID exists |
| 2 | Link both external IDs | Two `linked` rows, one `athlete_id` |
| 3 | Vanta sends `performance.assessment.completed` through its real send path | `202`, `identityStatus: linked`, `duplicate: false` |
| 4 | Replay step 3 byte-for-byte | `200`/`202` with `duplicate: true`, no second `app_reports` row |
| 5 | NIL Roster sends `nil.profile.updated` through its real send path | `202`, same `athlete_id` as step 3 |
| 6 | Replay step 5 | `duplicate: true` |
| 7 | Load `/dashboard/intelligence` as the canary owner | Both sources visible |
| 8 | Send with a mismatched `athleteId` | `identityStatus: conflict`, `athlete_id` null |
| 9 | Send with an unknown external ID | `identityStatus: unresolved`, `athlete_id` null |
| 10 | Delete canary data | No residue in any table |

Steps 8 and 9 use throwaway external IDs (`vanta-canary-conflict-0001`,
`vanta-canary-unmapped-0001`) so the primary mapping is not moved into conflict.

---

## 3. Expected state after steps 3 and 5

### Athlete Graph
Evidence rows from **both** sources under one `athlete_id`, each carrying a
`source_reference` back to its originating report. Expected domains: `physical_capacity`
and `movement_quality` from Vanta; `nil_market` from NIL Roster. Every node must be
traceable to a report ID — no evidence without provenance.

### Passport
`sources` lists `vanta` and `nil_roster`. Role-sensitive redaction verified from three
viewpoints:

| Viewer | Sees | Must not see |
|--------|------|--------------|
| Athlete/guardian | All | — |
| Recruiter | Performance, academics | NIL/sponsor commercial fields |
| Sponsor | NIL/market | Protected academic detail |

### Momentum
Deterministic: the same inputs produce the same score on repeat computation. Drivers must
cite Vanta performance evidence and NIL market evidence, each with an evidence ID
resolvable in the Graph. A missing dimension must reduce confidence, **never** be scored
as zero.

### Autopilot
Actions reference real evidence IDs. Every outreach action stays in `draft` and requires
explicit approval. **No automated email or SMS is sent at any point in this canary.**

### Stakeholder brief
Every claim cites an evidence ID present in the Graph. Invented IDs must be rejected and
the deterministic fallback used instead. Verify the fallback path by running the brief
once with the AI provider disabled.

---

## 4. Verification queries

Read-only, run after step 5:

```sql
-- One athlete, two sources
SELECT source_app, identity_status, count(*)
FROM app_reports
WHERE athlete_id = '00000000-0000-4000-8000-00000000ca11'
GROUP BY 1, 2;

-- Idempotency held
SELECT source_app, idempotency_key, count(*)
FROM app_reports
WHERE athlete_id = '00000000-0000-4000-8000-00000000ca11'
GROUP BY 1, 2 HAVING count(*) > 1;   -- expect zero rows

-- Both external IDs resolve to one canonical athlete
SELECT count(DISTINCT athlete_id)
FROM athlete_external_identities
WHERE external_athlete_id IN ('vanta-canary-0001', 'nil-canary-0001');  -- expect 1

-- Audit recorded both deliveries and both replays
SELECT outcome, count(*) FROM app_report_audit_events
WHERE idempotency_key LIKE '%canary%' GROUP BY 1;
```

---

## 5. Cleanup

```sql
DELETE FROM app_report_audit_events WHERE idempotency_key LIKE '%canary%';
DELETE FROM app_reports WHERE athlete_id = '00000000-0000-4000-8000-00000000ca11';
DELETE FROM athlete_external_identities
  WHERE external_athlete_id LIKE '%canary%';
DELETE FROM athletes WHERE id = '00000000-0000-4000-8000-00000000ca11';
```

Confirm with the verification queries returning zero rows.

---

## 6. Pass criteria

The canary passes only if **all** hold:

- both senders deliver through their own source transactions, not a manual request;
- both resolve to the same canonical UUID;
- replays are deduplicated;
- Graph, Passport, Momentum, Autopilot, and the stakeholder brief all reflect both sources;
- conflict and unresolved cases attach no `athlete_id`;
- role-based redaction holds from all three viewpoints;
- no outreach is sent;
- cleanup leaves no residue.

Canary success is **not** production Connected. Production NIL enrollment is a separate consented ownership path. See [NIL_ROSTER_SENDER_GUIDE.md](./NIL_ROSTER_SENDER_GUIDE.md).

## 7. Current blockers

| Blocker | Needed |
|---------|--------|
| Vanta repository unavailable | Local path or clone URL |
| NIL Roster repository | `Rexfordd2/nil-biz-matcher` production project `athlete-ledger`. Do not publish this integration through `athlete-ledger-beta` or `beta.athletehouze.com`. |
| Migrations `0015`-`0020` unapplied | Founder approval |
| `APP_REPORT_TOKEN` unset | Founder configuration |
| Clerk production configuration unconfirmed | Founder configuration |
