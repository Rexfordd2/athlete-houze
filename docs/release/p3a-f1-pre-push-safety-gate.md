# P3A F1 — pre-push safety gate

Release score: **57/100, NO-GO.** Zero new recurring costs. No production write, merge, deploy, or paid resource.

Status: **STOP BEFORE PUSH.** Safe Vercel deployment suppression is configured in-repo but **not proven** against the live `athleteledger` projects from this environment. Founder F1 approval is required before any GitHub push.

Exact push tips are the local `HEAD` values at approval time (also recorded in `/opt/cursor/artifacts/p3a-f1-reviewed-commits.log`). Do not push an amended tip that differs from the approved SHAs.

## 1. Exact local commits (reviewed)

Parent of both stacks is the existing remote P3 PR head. Working trees are clean.

### Athlete Houze (`Rexfordd2/athlete-houze`)

| | |
| --- | --- |
| Local branch | `cursor/p3a-zero-cost-preparation-1fd1` |
| Upstream tracking (do **not** push here) | `origin/cursor/p3-authenticated-acceptance-b303` = PR #51 `458486be8bb8d7c66c3f9380d509a17fe3b07adc` |
| Commits ahead of PR #51 | 6 |

| SHA | Subject |
| --- | --- |
| `77e24a13a11925420f579c208281e21bfdc292c2` | test(p3): refuse frozen databases, production origins, and non-development Clerk keys for P3 previews |
| `51b3ea165b7ef7ae98560d1a22d6eb4e7b604a9d` | feat(p3): check branch-scoped Preview values privately before they reach Vercel |
| `6be098c08dc7b24ad09af53b25fd44105239926e` | feat(p3): prepare only a proven-empty database, with no drop or reset path |
| `fa65e01c8bf50e052ab2b99ad8fd60d9d513b9bf` | docs(p3a): no-secret manifest, frozen-resource inventory, and staged browser acceptance |
| `7fd3b7874313c86718c69cfa13e43a681a91116f` | docs(p3a): F1 pre-push safety gate with branch-only Vercel deploy suppression |
| `089d77711e73887784c71807df18cc6476fd59fc` | docs(p3a): list F1 tip SHAs for founder review |

Files (P3A only): `.env.p3.preview.example`, `.gitignore`, `docs/release/p3a-*.md`, `drizzle.p3.config.ts`, `playwright.config.ts` (+4 lines), `scripts/p3-*.ts`, `src/lib/deployment/p3-preview-isolation.ts` (+ test), `vercel.json` (F1).

### Vanta (`Rexfordd2/Vanta`)

| | |
| --- | --- |
| Local branch | `cursor/p3a-zero-cost-preparation-1fd1` |
| Upstream tracking (do **not** push here) | `origin/cursor/p3-authenticated-acceptance-b303` = PR #22 `6f87298a50984d378008602b1e83fef23625c733` |
| Commits ahead of PR #22 | 4 |

| SHA | Subject |
| --- | --- |
| `e007fedb0c07f432adfcf2cfd64faf411820725a` | test(p3): isolate the Vanta preview from production Supabase and keep reporting off |
| `9a6bd5871c09052b23a9228a0d55059471115f3d` | docs(p3a): Vanta preview preparation and Supabase quota decision |
| `c5e8b42955ddb811c74af0a548541fa92fd4aee3` | docs(p3a): F1 pre-push safety gate with branch-only Vercel deploy suppression |
| `57a05283e6f0a20814c00cf9b59bee9d949f0b1d` | docs(p3a): list F1 tip SHAs for founder review |

Files (P3A only): `.env.p3.preview.example`, `docs/release/p3a-vanta-preview-manifest.md`, `scripts/lib/p3-preview-isolation.mjs`, `scripts/p3-preview-preflight.mjs`, `src/tests/p3-preview-isolation.test.ts`, `vercel.json` (F1).

## 2. Vercel Git integration (observed)

| Fact | Evidence |
| --- | --- |
| Both apps Git-linked under team `athleteledger` on Pro | P3 docs; founder-reported READY previews |
| Existing P3 branches already have READY preview builds | Founder report; Vanta alias still returns HTTP 302 to SSO |
| No branch-scoped Preview variables for the earlier P2 branches | `p3-preview-isolation-and-founder-action.md` |
| Vanta preview last reported production Supabase `puwjpnmlfwaxtrjtxxsj` | Same doc; treated as fail-closed |
| Houze preview last reported `appMode=production`, `dbConfigured=false` | Same doc (`APP_ENV` unset + Vercel `NODE_ENV=production`) |
| This environment has **no** usable Vercel API token | `VERCEL_TOKEN` empty; CLI not logged in |
| GitHub Deployments API | HTTP 403 for the integration |

Default Vercel behavior for a Git-connected project: **every branch push creates a Preview deployment** unless suppressed. Unspecified branches stay enabled when `git.deploymentEnabled` is an object ([Vercel git configuration](https://vercel.com/docs/project-configuration/git-configuration)).

## 3. Branch-specific suppression (configured, not proven live)

Root `vercel.json` in both repos (new files; the only other AH `vercel.json` is under `integrations/nil-roster-reporter/ledger-patch/` and is untouched):

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "git": {
    "deploymentEnabled": {
      "cursor/p3a-zero-cost-preparation-1fd1": false
    }
  }
}
```

- Disables automatic Git deployments **only** for `cursor/p3a-zero-cost-preparation-1fd1`.
- Does **not** set `"deploymentEnabled": false` globally.
- Does **not** change production branch behavior (`main` / production remain unspecified → still deployable).
- Does **not** disable the existing P3 acceptance branch `cursor/p3-authenticated-acceptance-b303` (that branch already has READY builds; this work must not update it).

### Why this is not yet "proven"

Suppression is documented Vercel behavior and is present in the commit that would be pushed. This environment cannot:

1. Read the live project setting that confirms the Git integration will honor `vercel.json`.
2. List deployments via GitHub or Vercel API.
3. Observe a canceled build without performing a push.

Until a post-push check shows **no new Preview deployment** for the P3A branch on both projects, suppression is **unproven**. Per the F1 brief: **STOP BEFORE PUSH**.

## 4. Push plan (only after F1)

Target a **new** remote branch. Do not update PR #51 / #22 heads and do not push to `main`.

```bash
# Athlete Houze
git -C /agent/repos/athlete-houze push -u origin HEAD:cursor/p3a-zero-cost-preparation-1fd1

# Vanta
git -C /agent/repos/Vanta push -u origin HEAD:cursor/p3a-zero-cost-preparation-1fd1
```

Immediate post-push checks (agent + founder):

1. `git ls-remote` SHA equals the reviewed local HEAD on both repos.
2. Vercel project Deployments: **no** new deployment for `cursor/p3a-zero-cost-preparation-1fd1` (or only a canceled/skipped build).
3. No Production deployment created.
4. Existing P3 acceptance branch SHAs unchanged (`458486be…` / `6f87298a…`).
5. GitHub Actions for the new branch: record pass/fail; skipped auth tests remain NOT RUN.

### Forbidden push targets

| Ref | Why |
| --- | --- |
| `main` / production | Unauthorized |
| `cursor/p3-authenticated-acceptance-b303` | Already has READY previews without proven isolation vars; a push would redeploy |
| Force-push / amend of reviewed SHAs after approval | Changes the reviewed set |

## 5. Credential exposure if suppression fails

If a Preview still builds for the P3A branch:

| App | Risk if Preview inherits current project env |
| --- | --- |
| Vanta | May again report production Supabase `puwjpnmlfwaxtrjtxxsj` (last observation). Reporting mode in the new code defaults to fail-closed for P3 checks, but the **running** preview still uses whatever is already set on the project. |
| Athlete Houze | May again resolve `APP_ENV` unset → `appMode=production`; `dbConfigured=false` if no Preview `DATABASE_URL`. |

Mitigation if an unauthorized Preview appears after push: founder cancels/deletes that deployment in Vercel immediately; do not set `AUTHENTICATED_WORKFLOW_READY`; do not point canary reporting at it.

Code on the P3A branch does **not** write production credentials. It adds fail-closed checkers and docs only. The hazard is **hosting** an unisolated Preview, not the commit content itself.

## 6. Scope check

Diff vs PR #51 / #22 heads is limited to P3A preparation, environment guards, documentation, synthetic tests, and this branch-specific `vercel.json`. No production account changes, no billing, no live credentials, no customer enrollment, no merge.

## 7. Local gates (re-run for F1)

Evidence under `/opt/cursor/artifacts/` (preserve prior P3A logs; add `p3a-f1-*.log`):

- Typecheck, eslint on changed files, full vitest / deployment suite, AH `next build`.
- Empty-DB rehearsal and Playwright gate logs from P3A remain valid for the same guard code.

## 8. Founder F1 approval checklist

Reply with an explicit approval that includes all of the following:

- [ ] Approve pushing **exactly** the reviewed local SHAs to remote branch `cursor/p3a-zero-cost-preparation-1fd1` on **both** repos.
- [ ] Acknowledge that live Vercel suppression is **not proven** from this agent environment, and that the founder (or the agent after approval) must confirm **no unauthorized Preview** was created.
- [ ] Forbid push/update of `cursor/p3-authenticated-acceptance-b303`, `main`, and production.
- [ ] Confirm no paid resource, Preview variable write, or redeploy of the existing P3 previews is authorized by F1.

Optional stronger control (founder dashboard, before push): Project Settings → Git → disable deployments for the P3A branch, or confirm Ignored Build Step will cancel non-production builds. Not required if post-push verification is accepted as the proof step.

## 9. Remaining gates after F1

| Gate | Status |
| --- | --- |
| F1 push approval | **REQUESTED — STOP** |
| C1 Clerk development keys + 5 synthetic users | BLOCKED |
| N1 empty Neon database | BLOCKED |
| S1 new Supabase project / Free-quota decision | BLOCKED (likely recurring-cost decision) |
| H1 fresh HMAC | BLOCKED |
| V1 branch-scoped Preview variables | BLOCKED |
| V2 Protection Bypass secrets in private CI | BLOCKED |
| L1 legal approval values | BLOCKED (blank; not invented) |
| R1 explicit redeploy of isolated previews | BLOCKED |

Release score remains **57/100, NO-GO** until new hosted authenticated evidence exists.
