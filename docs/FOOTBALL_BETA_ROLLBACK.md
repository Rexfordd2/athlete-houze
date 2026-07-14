# Football Beta — Rollback Plan

**Audience:** operators releasing football-beta / OpenNext Worker builds  
**Companion:** `docs/FOOTBALL_BETA_RELEASE_CHECKLIST.md`, `docs/FOOTBALL_BETA_OPERATIONS_RUNBOOK.md`, `docs/ROLLBACK_PLAN.md`, `docs/ATHLETE_GRAPH_ROLLBACK.md`  
**Rule:** Prefer additive revert + redeploy. Do not destructive-reset production data without an explicit ops plan and backup restore.

---

## Stale-host containment (public hosts serving obsolete Recruiter Map)

**Problem (observed 2026-07-14):** `athlete-houze.athlete-houze.workers.dev` and `athletehouze.com` both served Worker version **`a933e108-…` (2026-07-08)** — not the football-beta RC. Public symptoms:

- `/football` and `/investors` → **404**
- `/dashboard/recruiter-map` → **200** obsolete Recruiter Map with **“Fictional sample schools”** and **`tools/football-contact-engine` / contact_lake CSV path** leakage
- `www` → 301 apex (redirect OK)

**RC HEAD behavior (do not regress):** `/dashboard/recruiter-map` **redirects** to Recruiting Board; fiction stays under explicit `/demo*` surfaces; client graph copy uses opaque labels only. Enforcement: `src/lib/proof-package/public-surface-safety.ts`.

**Smallest safe option before any production cut** (pick one; do **not** leave a publicly advertised host on the stale build):

| Option | Action | When |
|--------|--------|------|
| **A — Preferred at production cut** | Deploy the approved RC (or newer) with `npm run build:sites` + `npm run deploy:sites` so apex + workers.dev both leave the July-8 build. Confirm `/dashboard/recruiter-map` redirects and `/football` + `/investors` return 200. | Only after go/no-go + preview smoke |
| **B — Emergency containment (no new beta features)** | If a full beta cut must wait: deploy a **minimal containment build from a branch that only** (1) redirects `/dashboard/recruiter-map` → Recruiting Board or a static maintenance page, (2) removes obsolete Recruiter Map UI from that bookmark, (3) keeps kill switches off. Still use existing OpenNext/Worker architecture — no DNS edits. | When stale fiction is customer-visible and RC cut is blocked |
| **C — Disable route traffic** | Not available as a first-class Cloudflare toggle without deploy; do **not** rely on robots.txt. Prefer A or B. | — |

**Explicitly out of scope for containment:** DNS changes; deleting demo fixtures from the repo; breaking labeled `/demo*` routes; migrating production DB.

**Verify after any containment/deploy:**

```powershell
$env:SITE_URL="https://athlete-houze.athlete-houze.workers.dev"
npm run external:qa
# Expect: /dashboard/recruiter-map redirect; fail if HTML still has Fictional sample schools / tools/football-contact-engine on non-demo paths
```

Roll **forward** to RC when ready; do not advertise apex until external QA passes on the intended host.

---

## Preview rollback (local OpenNext)

If `preview:sites` is unhealthy:

1. Stop the Wrangler preview process (free port `8787`).
2. Remove locked `.open-next` only after the preview process exits (`EBUSY` on Windows otherwise).
3. Redeploy preview from last known-good commit: `npm run build:sites` then `npm run preview:sites`.
4. Do **not** run `deploy:sites` as a preview recovery step.

---

## Immediate kill switches (no schema rollback)

Set on the Cloudflare Worker (Wrangler secrets / dashboard), then redeploy or restart bindings as required:

```env
ENABLE_DEMO_MUTATIONS=false
ENABLE_DEMO_RESET=false
ENABLE_OPERATOR_UI=false
ENABLE_PARSE_EXISTING=false
ENABLE_RECRUITING_BOARD_DEV_SEED=false
ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS=false
ENABLE_DEV_HEALTH=false
ENABLE_COACH_REVIEW=false
# Rebuild required for client gate:
# NEXT_PUBLIC_ENABLE_COACH_REVIEW=false
```

Optional board kill switch:

```env
ENABLE_RECRUITING_BOARD_BUILDS=false
```

Or unset `RECRUITING_ENGINE_SERVICE_URL` / token (builds fail safely; existing sessions remain in Postgres).

---

## Application rollback (Worker)

1. Identify last known-good commit: `git log --oneline -10`
2. Prefer `git revert <bad-sha>` on the release branch (preserves history).
3. Rebuild and redeploy:

```powershell
npm run build:sites
npm run deploy:sites
```

4. Record new Worker version ID in `SITE-HANDOFF.md` / release notes.
5. Run smoke checklist against `SITE_URL` (workers.dev or apex).

**Do not** `git push --force` to `main` unless explicitly authorized.

---

## Feature-scoped git reverts (football beta)

| Surface | Safe revert pattern |
|---------|---------------------|
| Phase 12 trust harden | Revert harden commit; keep kill switches forced off |
| Investor presentation | Revert presentation commit; registry may remain as docs |
| Athlete experience (Phase 10) | `git revert` completion commit; remove `/dashboard/progress` if needed |
| Support team (Phase 8) | Revert UI/engine commit; drop `0016` objects only with DB plan |
| Progressive graph (Phase 4) | See `docs/ATHLETE_GRAPH_ROLLBACK.md` for `0015` DDL drop |
| Privacy consent (`0017`) | Drop `consent_records` / `data_subject_requests` + enums after stopping writers; file store `.data/privacy` may still hold queue copies |

Always pair code revert with env kill switches if the bad release enabled mutations/operator UI.

---

## Database rollback

### Pending migrations (current production-like posture)

App DB validated 2026-07-14 is at **`0014`**. Migrations **`0015`–`0017` are not applied** in production. Until an approved apply:

- **No DB rollback required** for those tags.
- Code that tolerates missing progressive/support/privacy tables should prefer file-store or empty states (current design).

### After `0015`–`0017` have been applied

1. **Restore from backup** taken immediately before migrate (preferred).
2. Or run additive drop scripts only on disposable/pilot first:
   - Graph: `docs/ATHLETE_GRAPH_ROLLBACK.md`
   - Support-team (`0016`): drop invitation/check-in tables + related enum values with DBA review (enum value removal is nontrivial on Postgres — prefer backup restore)
   - Privacy (`0017`): `DROP TABLE` consent/DSAR tables + enums
3. Repair `drizzle.__drizzle_migrations` only as part of a documented restore — do not hand-edit production journals casually.

**Never** run destructive rollback SQL against production without:

- Confirmed backup  
- Writer freeze  
- Explicit founder/ops approval  

---

## Recruiting Board / engine rollback

Full detail: `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md` § Rollback.

Quick options (preserve data):

1. Hide or leave nav; set `ENABLE_RECRUITING_BOARD_BUILDS=false`
2. Stop external engine host (single private-pilot replica)
3. Keep `RECRUITING_BOARD_SESSION_STORE=db` — do not truncate `recruiting_board_*`
4. **Do not delete** `tools/football-contact-engine` contact lake / outputs

---

## Domain / DNS rollback

If a domain attach causes outage:

1. Keep workers.dev as emergency URL.
2. Do not delete MX/TXT/SPF/DKIM/DMARC when fixing apex conflicts.
3. Detach custom domain in Workers → Domains & Routes if Worker is unhealthy; restore last good Worker version.

---

## Demo data recovery

```env
ENABLE_DEMO_MUTATIONS=false
ENABLE_DEMO_RESET=false
```

On a **dedicated** demo DB only:

```powershell
npm run db:migrate
npm run db:seed
```

Never re-seed production that holds real athlete data. Demo graph seed is blocked in `APP_ENV=production` unless `ALLOW_DEMO_GRAPH_SEED=1` (disposable only).

---

## Local fall back

```powershell
Copy-Item .env.demo.example .env.local
# Set a local DATABASE_URL
npm run db:migrate   # or disposable push — see ops runbook
npm run db:seed
npm run dev
```

---

## Rollback decision tree

```text
Symptom
├─ Bad claims / unsafe UI copy     → revert commit + redeploy; mutations off
├─ Operator tools exposed          → ENABLE_OPERATOR_UI=false (+ token unset)
├─ Board builds failing / costly   → ENABLE_RECRUITING_BOARD_BUILDS=false or stop engine
├─ Schema migrate went wrong       → restore backup (preferred)
├─ Apex serving wrong origin       → detach domain; use workers.dev; fix DNS
└─ Suspected secret leak           → rotate (docs/SECRET_ROTATION_NOTICE.md); redeploy
```
