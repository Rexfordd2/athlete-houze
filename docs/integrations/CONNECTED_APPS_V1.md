# Athlete Houze connected-apps foundation (QA-only)

Status: development candidate, NOT a production enablement or an open write API.

## Purpose

Athlete Houze is the athlete-controlled intelligence and next-step hub. Specialized sport, recruiting, training, coaching, and management applications keep their own workflows. Athlete Houze should receive consented, verified source summaries through reviewed adapters and combine them into Athlete Graph and Intelligence. One athlete may have multiple sports; a provider must not silently overwrite their primary sport.

## What is implemented in this candidate

- A read-only authenticated Connected Apps directory uses the same per-athlete inventory as Athlete Graph Sources. It does not accept or display credentials.
- Supported receiver catalog entries and honest current statuses are reused; an integration's existence or a synthetic QA report cannot mark a provider Connected.
- Vanta and NIL Roster pairings remain managed through existing authenticated Intelligence controls. No new generic pairing endpoint has been opened.
- Four planned partner categories are visible: recruiting, training, team management, sports analytics. They are not falsely advertised as available connections.
- A strict versioned partner-application manifest is available for future manual review. Validating a manifest NEVER authorizes ingestion or connects a user.
- The duplicate hard-coded Secrets of Athleticism "Not connected" Graph card is removed. Its actual inventory status remains visible.

## Mandatory onboarding and certification

1. Legal/privacy and purpose review. Specify which athlete and guardian can consent, including youth account rules. Exclude unconsented private health data, diagnoses, messages, journals, camera footage, contracts, and private coach contact records.
2. Identify sender ownership and authentication: review a per-provider scoped signing credential or narrowly scoped OAuth design. Do not share the global QA receiver secret with unapproved parties.
3. Establish account pairing from the authenticated user in BOTH systems. A claimed athlete ID, matching email/name, or school must never auto-link an external identity. Display selected athlete and intended data categories before consent.
4. Validate explicit allowlisted event kinds and data types at the server. Enforce payload size, replay window, origin rules, provenance, timestamp, idempotency, source scope, and athlete-level authorization.
5. Preserve raw source provenance and confidence limitations. Receiving a report is not proof of recruiting interest, a verified athletic statistic, eligibility, or income.
6. Revocation must block future linking; previously retained evidence follows documented retention/deletion choices. Never backfill formerly held reports without separate informed consent.
7. Authenticate and execute two-family isolation and revoked-coach tests. Use real sender modules against a dedicated Preview receiver and QA database. Verify duplicate suppression, unpaired quarantine, unauthorized signature denial, and no cross-family reads.
8. Production gating is a separate decision: scoped Production sender keys, migration/backup review, rate limits, observability, rollback, and founder approval. No new provider is enabled by merging the directory.

## Current status boundaries

- Existing source code has signed ingest and pairing contracts for Vanta, GameSpeed, NIL Roster, and Secrets of Athleticism.
- NIL Base is planned; its direct ingest/identity mapping is not implemented here.
- Other third-party recruiting, training, sports analytics and management apps are planned categories, not certified vendors.
- The partner manifest is proposal validation only. No general OAuth implementation, arbitrary app write access, app marketplace, billing or automatic outreach is included.
- Medical/health details from Secrets remain private and are not part of recruiting evidence.

## Follow-on implementation slices

A. Partner approval registry: approved source IDs and scope-limited secrets, without relaxing the existing source-app allowlist.

B. Source-specific consent UX: choose which athlete, partner, evidence categories and retention window, with a clear disconnect and deletion path.

C. Signed ingest and reconciliation: per-provider auth, scoped identities, event validation, immutable revisions, replay protection, retries, audit evidence, and observable errors.

D. Sport-aware data mapping and two-way handoffs: normalize verified recruiting/performance/management evidence; any outbound task requires an explicit human action. Never make automatic coach outreach a side effect of connecting.

E. Repeatable hosted acceptance: multi-family and multi-sport fixtures, sender-to-Preview certification, unauthorized reads, disconnect/reconnect, consent expiry, zero leaked secrets or private records.

## QA release separation

This branch intentionally does not modify PR #55, its release decision, any migrations, production keys, paid entitlements, or production deployment. Founder approvals for merge, migrations, and production deployment remain separate.
