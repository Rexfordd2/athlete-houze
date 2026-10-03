# Release closure — 2026-10-03

Production remains the already published candidate. This task did not deploy, migrate, or edit application source.

## Identity

| Item | Value |
| --- | --- |
| Candidate SHA | `be7e9a564eee7528d9e4fa92bcf41297aa8be394` |
| Production evidence SHA | `fd548b1b2b4ddcfbb60f8fe13a6b7d89142c581e` |
| Preview evidence SHA | `f04a12bb2cee261b0c00e92cf3aae671bd4d9678` |
| Production evidence remote | `origin/recovery/production-evidence-be7e9a5` |
| Preview evidence remote | `origin/recovery/hosted-preview-evidence-be7e9a5` |
| Candidate remote | `origin/recovery/validated-preview-be7e9a5` |
| Pre-reconciliation `origin/main` | `51fccdbafc093bee091e7e0925825032946bb63a` |
| Production Worker version | `e8bb470e-8508-4d1e-a745-e7f096432f00` |
| Production deployment | `2e3600a1-ad52-40f3-b0d3-b178573049dd` |
| Rollback version | `bfa7462f-a0e1-48ec-a944-446df80d14b1` |

## Evidence durability

Secret review of `fd548b1b2b4ddcfbb60f8fe13a6b7d89142c581e` found one documentation mention of the `CLOUDFLARE_API_TOKEN` variable name and no credential values, database URLs, tokens, or cookies. The commit contains only `docs/recruiting-transfer/evidence/production-be7e9a5-20261003/PRODUCTION_VALIDATION.md`.

`origin/recovery/production-evidence-be7e9a5` resolves to `fd548b1b2b4ddcfbb60f8fe13a6b7d89142c581e`. It was not merged.

## Main comparison

`origin/main` and `be7e9a564eee7528d9e4fa92bcf41297aa8be394` have no merge base.

| Item | Value |
| --- | --- |
| Main root | `08a0ee736d5f55c7ee334841301a481c060c7ad5` |
| Candidate root | `760692a52689183c7921000a9938488a4f20d680` |
| Main commit count | 445 |
| Candidate commit count | 15 |
| `origin/main` ancestor of candidate | no |
| Candidate ancestor of `origin/main` | no |
| `git diff origin/main...be7e9a5` | refused: no merge base |
| Tree comparison `origin/main` vs candidate | 719 files: 86 added, 17 modified, 616 deleted |

The candidate is a 15-commit history. It is not current `main` plus the timeout change. Its tree is missing 616 files that exist on `origin/main`.

### Reconciliation matrix

| Area | Main | be7e9a5 | Intended change | Risk |
| --- | --- | --- | --- | --- |
| Loopback timeout classifier | absent | `src/db/loopback-connect-timeout.ts` added | yes, part of the deployed candidate | cannot apply through a normal merge |
| Database operation deadlines | absent | same new module and its test | yes | same |
| Rehearsal gate | absent | `src/lib/recruiting-transfer/rehearsal-gate.ts` added | yes | same |
| Recruiting application | absent | new `src/lib/recruiting-transfer/` tree, proof scripts, and docs | present in the deployed tree | unrelated history; not a small patch on main |
| Graph | current main page and workspace | `athlete-graph/page.tsx`, `AthleteGraphWorkspace.tsx`, and `load-graph-sources.ts` differ | deployed behavior includes these edits | overlapping files with main |
| Intelligence | current main page | `dashboard/intelligence/page.tsx` and `nil-roster-connect.ts` differ | deployed behavior includes these edits | overlapping files with main |
| Ownership/auth | `src/lib/auth` matches | no diff in `src/lib/auth` | no separate auth rewrite | middleware differs |
| Middleware | current main | 10-line server-action session exception plus `middleware.test.ts` | present in the deployed tree | overlapping request path |
| Migrations | through the main journal | adds `0039` through `0042` and changes `_journal.json` and `src/db/schema/index.ts` | files are in the candidate; production publish did not run them | merging could make a later migrate apply new SQL |
| Cloudflare configuration | `wrangler.jsonc` matches | no diff | no config change | none in the file diff |
| Package/dependency files | `package-lock.json` matches | `package.json` adds two local proof scripts | scripts only | low by itself |
| Deployment scripts | `scripts/deploy-sites.ts` and `scripts/build-sites.ts` match | no diff | no deploy-script change | none in the file diff |
| Tests | current main suite | adds recruiting-transfer, loopback, and migration tests; modifies one FitMap test | present in the deployed tree | cannot be separated from the unrelated history |
| Rest of application | 616 files present | those files absent from the candidate tree | not an intended deletion from main | PR would not be a clean three-dot reconciliation |

Seventeen overlapping files differ, including FitMap store, NIL roster routes, Graph, Intelligence, database client, and schema index. Eighty-six files exist only on the candidate.

## Pull request

Not created. `git diff origin/main...be7e9a5` cannot be formed, and the candidate contains a separate root plus 616 files that current main has and the candidate does not. Reconciling that silently would not preserve a clear, safe path from current main to the tested production tree.

| Item | Value |
| --- | --- |
| PR number | none |
| PR URL | none |
| Checks | not run |
| Review state | not opened |
| Mergeability | not applicable |
| Merge | NOT EXECUTED |
| Reconciled main SHA | none |
| `be7e9a5` reachable from `origin/main` | NO |

## Workflow triggers

| Event | Workflow | Deploys? | Target |
| --- | --- | --- | --- |
| PR opened against `main` | Verify Athlete Houze | no | typecheck, lint, test, `npm run build` |
| Push to a recovery branch | no workflow in `.github/workflows` | no | none |
| PR merged into `main` | no automatic workflow | no | none |
| New commit pushed to `main` | no automatic workflow | no | none |
| `workflow_dispatch` of Deploy Athlete Houze production | Deploy Athlete Houze production, only when the ref is `refs/heads/main` | yes | `npm run deploy:sites` for `athlete-houze` |
| `workflow_dispatch` of Verify | Verify Athlete Houze | no | validation only |
| `workflow_dispatch` of Recruiting native PostgreSQL rehearsal | disposable Postgres CI | no | not a Cloudflare Worker |

The production workflow checks `github.sha` against live `releaseSha` after publish. Dispatching it from current `origin/main` (`51fccdbafc093bee091e7e0925825032946bb63a`) would publish that SHA and replace the live candidate. It was not dispatched. The workflow file does not run a database migration and does not target `athlete-houze-football-beta-preview`.

Branch protection could not be read: GitHub returned 403 because this private repository does not expose the branch-protection API on the current plan. No bypass was attempted.

Normal production workflow: BLOCKED. The file is understood, but there is no reconciled main, and a manual dispatch from current main would deploy a different SHA.

## Live release after this task

No deployment was performed.

| Surface | Result |
| --- | --- |
| `https://athletehouze.com/api/healthz` | HTTP 200, `appMode=production`, `releaseSha=be7e9a564eee7528d9e4fa92bcf41297aa8be394`, `ok=true`, `dbReachable=true`, `launchReady=true` |
| `https://beta.athletehouze.com/api/healthz` | HTTP 200, `appMode=preview`, `releaseSha=be7e9a564eee7528d9e4fa92bcf41297aa8be394`, `ok=true`, `dbReachable=true` |

## Branches retained

Do not delete:

- `recovery/validated-preview-be7e9a5`
- `recovery/hosted-preview-evidence-be7e9a5`
- `recovery/production-evidence-be7e9a5`
- `recovery/release-closure-be7e9a5`

None of these are obsolete. `be7e9a5` is not reachable from `origin/main`.

## Closure result

RELEASE RECONCILIATION = FAIL

The production evidence is durable, live production and preview still serve the candidate, and no unauthorized deploy occurred. Repository reconciliation did not happen because the candidate and `origin/main` are unrelated histories.
