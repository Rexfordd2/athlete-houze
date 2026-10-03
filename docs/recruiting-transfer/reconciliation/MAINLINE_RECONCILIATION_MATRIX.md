# Mainline reconciliation matrix — 2026-10-03

`origin/main` is `51fccdbafc093bee091e7e0925825032946bb63a`. Live production is `be7e9a564eee7528d9e4fa92bcf41297aa8be394`. Those histories do not share a merge base. This matrix compares the two trees directly and records what the main-based candidate changes.

The main-based candidate keeps main's product tree. It adds the validated fail-closed timeout, deadline, and rehearsal classification. It does not import the unrelated candidate history and does not copy migrations `0039`–`0042`.

| Capability | main | live be7e9a5 | Action | Evidence |
| --- | --- | --- | --- | --- |
| Recruiting Board, session, and decision persistence | Present | Present, older overlapping edits | Preserve main | Main already serves the owned board. Candidate board files were not copied. |
| Athlete Graph | Present, caller deadlines fixed at 6000/8000 ms | Same pages plus loopback deadline extension and a transfer projection hook | Keep main's Graph loader. Pass deadlines through `databaseOperationDeadlineMs` | Hosted Graph on the live candidate used the normal caller deadlines. Local loopback needs 28000 ms. |
| Intelligence | Present, caller deadline fixed at 8000 ms | Same page plus loopback deadline extension | Keep main's assembler. Pass the 8000 ms caller deadline through the helper | Preview and production stay at 8000 ms. Local loopback becomes 28000 ms. |
| FitMap | Present and newer than the candidate overlap | 17-file overlap includes `store-drizzle.ts` and one FitMap test | Preserve main | No proven FitMap defect in the live safety contract. |
| Clerk provisioning and athlete ownership | Present | `src/lib/auth` tree matches main | Preserve main | Ownership tests stay the main suite. |
| Middleware | Present | Adds a localhost server-action cookie exception | Preserve main | The exception is not required for hosted preview or production. |
| Database client | `connect_timeout` fixed at 5 seconds | Uses `postgresConnectTimeoutSeconds` | Adapt main's existing client | Hosted runtimes stay at 5 seconds. Positive local loopback may use 20 seconds. |
| Loopback timeout classifier | Absent | Fail closed unless runtime is positively local and the host is loopback | Add the helper and its tests | Unknown, empty, staging, preview, and production stay at 5 seconds. |
| Operation deadlines | Callers pass 6000/8000 directly | Helper returns the caller deadline unless the 20 second connect allowance is selected | Add the helper and call it from Graph and Intelligence | Local extension is connect seconds × 1000 + 8000 ms. |
| Transfer rehearsal gate | Absent. No transfer runtime. | Allowed only for mode `development`, a positive local runtime, and disposable loopback database `athlete_houze_transfer_dev` | Add the gate and a startup assertion. Do not add the transfer sender, pairing, or outbox | Preview, production, hosted, unknown, malformed, and mode-off inputs are denied. |
| Transfer application, pairing, and NIL receiver | Absent | Present and fail-closed outside local rehearsal | Do not port | Production publish did not enable `AH_RECRUITING_TRANSFER_MODE`. |
| Preview and production env guards | Present | Present | Preserve main | `wrangler.jsonc`, `scripts/deploy-sites.ts`, and `scripts/build-sites.ts` match between the trees. |
| Package files | Current main lockfile | `package.json` adds two local proof scripts | Do not port | The scripts belong to the unported transfer proof. |
| Migrations `0000`–`0038` | Present, journal ends at `0038_unified_operating_system` | Present | Preserve main | Production is already operating on this journal. |
| Migrations `0039`–`0042` | Absent | Recruiting transfer outbox, bound acknowledgement, pairing fences, and revocation receipts | Do not port | The production publish did not apply them, and this candidate does not execute that schema. |

## Migration audit

No production SQL was run. There is no public health field for the migration journal. The controlled production publish of `be7e9a5` did not migrate, and that release stayed healthy without these tables.

| Migration | Main | Candidate | Prod applied? | Runtime required? | Action |
| --- | --- | --- | --- | --- | --- |
| `0038_unified_operating_system` | Present. Last journal entry. | Present | Already the established production journal | Yes, for the current product | Preserve |
| `0039_recruiting_transfer_outbox` | Absent | Present | No. Not applied by the production publish | No. Transfer sender is not ported | Do not port |
| `0040_recruiting_transfer_bound_ack` | Absent | Present | No | No | Do not port |
| `0041_recruiting_pairing_fences` | Absent | Present | No | No | Do not port |
| `0042_recruiting_revocation_receipts` | Absent | Present | No | No | Do not port |

Schema change required for this main-based candidate: no.
