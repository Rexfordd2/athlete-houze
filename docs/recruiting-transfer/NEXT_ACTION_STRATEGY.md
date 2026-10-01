# Recruiting transfer: next-action strategy

Date: 2026-10-01. Scope: recovered development candidates; no production activation.

## Decision and purpose

**Logical inference / recommendation:** Finish one reliable family recruiting journey before widening sport coverage. The immediate engineering action is a reproducible, isolated database rehearsal. Account-owned targets and drafts cannot support a reliable release if a fresh environment cannot reconstruct their prerequisite schema.

The selected action addresses a known setup failure, not all release risks. Historical migration SQL stays unchanged. Any compatibility adjustment must be explicit, transactional, source-pinned and confined to disposable development databases. No success should be described as a verified production migration.

## Product ownership

| Area | Intended owner | Boundary |
|---|---|---|
| Private athlete context, intelligence and development coordination | Athlete Houze | Receives authorized summaries; avoids competing mutable recruiting records |
| Recruiting targets, workflow, outreach drafts and athlete-facing opportunity portfolio | NIL Roster | Account-owned records; public visibility requires its own consent/review |
| Institutional deal and document operations | NIL Base | Separate enterprise workflow; software descriptions do not establish legal services or compliance |
| Performance, education and recovery inputs | Respective ecosystem applications | Capability and consent must be verified before describing an integration as working |

**Verified fact about intent:** The supplied Master Plan explicitly assigns recruitment, portfolios and athlete visibility to NIL Roster, enterprise NIL operations to NIL Base, and umbrella coordination to Athlete Houze. The current conversation further assigns Houze the private intelligence/profile role. These are requirements, not evidence that every named capability exists.

## Ordered work

1. **Current action — reproducible schema and recovery.** Restore the recorded candidate, reproduce the historical 0003 failure, verify a narrowly scoped compatibility procedure, retain a transparent result for every subsequent migration, and exercise the real recruiting path on the resulting schema if the complete chain can be reconstructed. Refuse unexpected schema or data; do not silently substitute a partial schema for a full-chain result.
2. **Release verification — real identities and native database.** Execute the prepared native PostgreSQL rehearsal on a fresh isolated instance. Then verify actual Clerk/Supabase account pairing, lost acknowledgements, disconnect/reconnect ordering, owner-only Graph display and an end-to-end two-account browser journey. Existing synthetic-auth and PGlite tests remain useful but distinct.
3. **Product completion — current recruiting summaries.** Add a consented NIL-owned change-to-Houze summary path and a durable retry worker. Current candidate documentation states that NIL edits do not automatically update the acknowledgement-based Graph projection. Acceptance: a NIL change reaches the owner summary, refresh preserves it, stale retries cannot overwrite it, and revocation stops future delivery. Preserve NIL as the recruiting source of truth.
4. **Sport expansion — verified capability by sport.** Use a sport registry to drive intake and readiness. Establish each school/team offering and appropriate recruiting URL from evidence. A general college athletics homepage does not establish that a specific sport exists or accepts recruiting inquiries. Enable a sport only after its intake-to-saved-target-to-draft-to-summary journey and account isolation pass; label research-only capabilities accurately.
5. **Ecosystem audit — one application at a time.** Confirm deployment source, identity boundary, data contract and a useful athlete action for each application. The supplied plans alone cannot prove Vanta, GameSpeed, Secrets or NIL Base integration readiness.

## Acceptance for the immediate action

- Candidate archive hashes and repository source trees match the prior receipt before changes.
- The original 0003 failure is reproduced from unchanged SQL.
- Default conversions preserve valid rows and restore intended enum defaults; invalid data rolls back without partial schema or row changes.
- The rehearsal refuses unexpected source/schema/runtime inputs and uses no remote database credentials or migration journal fabrication.
- Every file in the intended chain is accounted for. Any additional failure remains visible rather than being skipped.
- Paired recruiting proof explicitly records whether its Houze database used the historical prerequisite subset or the new full compatibility rehearsal.
- Native concurrency, hosted authentication, whole-database restore and production deployment remain outstanding unless independently executed.

## Source interpretation

**Verified sources:** `Athlete House.pdf` (six pages) and `Athlete Houze Master Plan.pdf` (sixteen pages), supplied in this conversation. The Master Plan's NIL Roster/NIL Base distinction and final architecture are the main product references. The first document's partnership-page focus remains relevant to partner communications, while its domain “TBD” is historical planning rather than current infrastructure evidence.

**Verified candidate evidence:** `APPLICATION_HOOKUP.md`, the prior workflow archive manifest, and `evidence/paired-runtime-20261001/`. The archived candidate starts at Houze `1312377011e1e6cc8cf80b5c99ecff2c945d24bc` and NIL `e6ca6ebf0c781a1653101bd049813c138be85f8d`.

**Unknown / unverified:** Current deployed infrastructure state, availability of matching preview auth credentials, full all-sport parity, and the content of missing later Cursor commits. I cannot confirm this with high certainty: that the ecosystem is ready for production cutover or unattended operation.

Confidence: 0.94 for the priority decision grounded in the supplied plans and restored candidate evidence. This is a judgment, not a production-readiness measurement.
