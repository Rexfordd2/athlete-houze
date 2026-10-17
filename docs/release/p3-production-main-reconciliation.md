# Production SHA versus main — keep, port, drop

Compared directly on 2026-10-13. No production write. No merge.

| Tree | SHA | Date |
| --- | --- | --- |
| Live production | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` | 2026-10-03 |
| `origin/main` | `13e4a6569e53cae67586374dacc467384ed4d905` | 2026-10-04, merge of PR #42 |

The histories do not share a merge base.

- Production root: `760692a52689183c7921000a9938488a4f20d680`
- Main root: `08a0ee736d5f55c7ee334841301a481c060c7ad5`
- Commits reachable from main and not from production: 447
- Commits reachable from production and not from main: 15
- Tree diff `be7e9a56` → `13e4a65`: 617 added, 81 deleted, 15 modified
- 615 of the additions are `tools/football-contact-engine`, which exists on main and is absent from the production commit

`13e4a65` is the merge that already recorded this split in `docs/recruiting-transfer/reconciliation/MAINLINE_RECONCILIATION_MATRIX.md` when main was `51fccdbafc093bee091e7e0925825032946bb63a`, plus commit `5611aad` (fail-closed local database timeouts without importing the production history). Re-checked at `13e4a65`:

- Journal ends at `0038_unified_operating_system`
- Migrations `0039`–`0042` are absent
- `src/lib/recruiting-transfer/` is absent
- `databaseOperationDeadlineMs` is present on the Graph page, Intelligence page, and `src/db/client.ts`
- `src/db/loopback-connect-timeout.ts` is present

## Keep on main

Preserve the main product tree: Recruiting Board, Athlete Graph, Intelligence, FitMap, Clerk ownership, middleware, migrations `0000`–`0038`, and the preview/production env guards. The loopback timeout helper and the transfer rehearsal gate added by `5611aad` stay on main. Hosted preview and production keep the 5 second connect timeout. The 20 second allowance is only for a positively identified local loopback.

## Port

Nothing further from `be7e9a56` needs to be ported. The deadline helper and the fail-closed loopback classifier are already on `13e4a65`.

## Drop

Leave these on the production commit. Do not copy them onto main and do not apply their SQL.

The 15 production-only commits, oldest first:

1. `760692a` Restore hash-verified recruiting transfer review patch
2. `29330b2` Harden recovered recruiting sender and pair it with local HTTP SQL proof
3. `fe10f91` Connect local recruiting decisions and verified NIL summaries to Athlete Graph
4. `1312377` Verify recruiting application persistence and account-owned workspace with local SQL
5. `b550fbc` Add guarded full-schema development migration rehearsal
6. `e2ea6e3` Verify recruiting transfer against complete development schema and record release strategy
7. `6850518` Run the recruiting transfer proof on disposable native PostgreSQL
8. `f239b33` Record the disposable native PostgreSQL recruiting gate
9. `1896f0d` Record the PostgreSQL 18 native recruiting proof
10. `9623fc7` Record the real-authentication gate attempt
11. `7ba92d0` Allow local Docker connects and record the authenticated recruiting journey
12. `80c61d2` Keep Graph deadlines behind the loopback connect allowance
13. `7b75370` Lock the recruiting rehearsal gate against unknown runtimes
14. `b02e2b8` Prove loopback deadlines are the connect allowance plus the query margin
15. `be7e9a5` Fail closed when the loopback timeout is not positively local

Files present on `be7e9a56` and absent from `13e4a65` stay dropped:

- `src/lib/recruiting-transfer/**` (application, pairing, sender, NIL receiver, outbox)
- `src/db/migrations/0039_recruiting_transfer_outbox.sql` through `0042_recruiting_revocation_receipts.sql`
- `src/db/schema/recruiting-transfer.ts`
- `src/app/api/integrations/nil-roster/server-link-status/**`
- `integrations/nil-roster-reporter/ledger-patch/**`
- `scripts/recruiting-transfer-proof/**`, `scripts/dev-migration-rehearsal/**`, `scripts/prove-recruiting-transfer-roundtrip.ts`, `scripts/dev-apply-migration-0039.ts`
- `.github/workflows/recruiting-native-proof.yml`
- `docs/recruiting-transfer/**` evidence logs and the production-only reports (main keeps only `docs/recruiting-transfer/reconciliation/MAINLINE_RECONCILIATION_MATRIX.md`)

The 15 modified paths stay as they are on main: `package.json`, NIL roster link/disconnect routes, FitMap route, Athlete Graph page and workspace, migration journal, schema index, graph loader, college-universe test, FitMap store, intelligence-spine NIL connect, and middleware. The production middleware localhost server-action cookie exception is not required for hosted preview or production.

## Release consequence

A production deploy of `13e4a65` would replace the orphan production history with main. That deploy is not authorized. Recruiting transfer, NIL Roster pairing, and migrations `0039`–`0042` stay out of this sprint. The production publish of `be7e9a56` did not apply those migrations.
