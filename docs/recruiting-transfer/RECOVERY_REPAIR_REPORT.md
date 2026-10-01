# Recovered recruiting transfer: local repair report

## Outcome

The recovered sender and receiver now share the `recruiting-transfer/1.1` bound acknowledgement contract while preserving the existing `1.0.0` shortlist-decision event. This is development-only transfer infrastructure. It is not a completed recruiting product or a production cutover.

## Source and preservation

Houze app source was reconstructed from GitHub base `51fccdbafc093bee091e7e0925825032946bb63a`, verified by Git blob hashes, then the archived candidate patch was applied. Recovery snapshot commit: `760692a52689183c7921000a9938488a4f20d680`. The reconstruction omits 614 historical football-engine output files and one screenshot README; it is not a full historical Git clone. Application source, configs, tests and binary app assets were recovered.

NIL base: `2534a012806c9190fd1c7b34a9bc8fd48731fb51`; recovered snapshot: `56be1b3b29a486993751b1907366ff544d5b35bc`; receiver repair: `9f79a34b488fe67758b3c3f823423154f71e7e59`; sport-filter fix and journey audit: `6fbc1bb`.

Missing commits `85ce43e`, `a8886e8`, `2f10e05`, and preparation commit `8da830b` were not accessed, replaced or claimed recovered. Their source environments were not modified. Exact final local revisions and artifact hashes are recorded in the delivery manifest.

## Repairs

- Server-owned mapping links a Houze athlete UUID and expected external ID to a Supabase account UUID. Missing/revoked/mismatched links fail closed; no Clerk ID is assumed to be a Supabase UUID.
- The receiver SQL transaction checks duplicate identifiers and full payload equality, rejects equal-revision conflicting content, preserves stable record identity, and prevents stale events from overwriting newer state.
- Restricted receiver/owner roles and RLS prevent client writes and cross-account reads. Existing unowned rows are not automatically assigned.
- The sender rejects conflicting outbox reuse and validates all acknowledgement identity, revision and authorized-summary fields before marking delivery complete.
- Node/Vite preserve signed request bytes, reject invalid UTF-8 and unknown fields, and enforce the size bound during streaming. Production/preview and nonlocal delivery remain disabled.
- A small NIL sport-dropdown handler fix removes a stale-state overwrite.

## Verification and limits

Houze: 24 focused tests passed in the recovered app checkout. NIL: 24 focused receiver tests, default typecheck, and explicit API typecheck passed. Independent source review found and led to fixes for the mapping-lock RLS policy, streaming body limit, client-address check and UTF-8 BOM handling.

The real NIL Vite route, Houze sender and SQL function passed 16 grouped checks on disposable PGlite/PostgreSQL: round trip, retry/lost acknowledgement, conflict, stale/equal/newer revision, mapping revocation, restricted roles, cross-account reads and outbox-row snapshot replay. All 13 NIL application SQL migrations were executed; Supabase platform auth objects were fixtures. The native PostgreSQL server cannot run under this container's supported UID setup, so native multi-session concurrency and database login authentication remain unproven. Houze's full historical migration chain and whole-database backup restoration were not rehearsed.

Automatic approval review blocked the broader NIL suite after an existing launch-status test attempted `https://test.example.com`; no full-suite pass is claimed. A full Houze suite, production build/deploy and real-account authentication were not run for this repair.

The synthetic Chromium journey confirmed football selection and shortlist persistence. It also demonstrated missing Board synchronization and missing draft persistence. Anonymous profile hydration reset under the offline fixture; that does not establish production account data loss. There were zero send calls.

## Run the current proof

The previous unbound proof is preserved at `archive/legacy-roundtrip-proof.ts.txt` as historical source only. The existing npm command now launches the paired, bound proof:

```sh
npm ci --ignore-scripts --prefix scripts/recruiting-transfer-proof
npm run prove:recruiting-transfer -- --nil-root /absolute/path/to/recovered-nil --out /absolute/path/to/local-evidence
```

Install both applications' locked dependencies first. No hosted database URL or live credentials are required. See `scripts/recruiting-transfer-proof/README.md` for limitations.

## Next required product work

1. Connect the actual shortlist action to the durable transfer outbox and expose the account-owned receiver records in NIL's Board. Resolve program identity mapping explicitly; do not infer identity from display names.
2. Add account-scoped saved outreach drafts and reload recovery, without sending mail.
3. Expose the authorized recruiting summary in the Houze Graph through the existing ownership/reporting boundary.
4. Prove authenticated profile hydration, account-link provisioning and revocation with synthetic accounts on isolated native Postgres/Supabase, then rerun the entire football journey and migration-journal rehearsal.

No push, merge, hosted database migration, production enablement, deployment, DNS change or email occurred.
