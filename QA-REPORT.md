# QA Report — Athlete Houze (RC-4C)

**Date:** 2026-07-07  
**Scope:** RC-4C production domain prep — docs, routes, safety, local gates  
**Workers.dev URL (testing only):** https://athlete-houze.athlete-houze.workers.dev  
**Target production URL:** https://athletehouze.com *(blocked — DNS conflict; do not share publicly until external QA passes)*

---

## Executive summary

**RC-4C MVP routes and safety copy are configured for production domain prep.** Custom domain routing remains **blocked**: apex A/AAAA records conflict with Worker custom domain attach (Cloudflare error **100117**). **Do not share `athletehouze.com` publicly until DNS is fixed and `npm run external:qa` passes on that host.**

---

## Deployment

| Item | Value |
|------|-------|
| Status | **SUCCESS** (Worker) / **PARTIAL** (custom domains) |
| Version ID | `5acc2438-1ae9-444c-ad76-8ba195c40319` |
| Command | `npm run deploy:sites` |
| Build env | `NEXT_PUBLIC_SITE_URL=https://athletehouze.com` |

---

## Quality gates (local — 2026-07-07)

| Gate | Result |
|------|--------|
| `npm run lint` | **PASS** |
| `npm run typecheck` | **PASS** |
| `npm run test` | **PASS** (363/363 on `launch:check`; 2 flaky timeouts on first isolated run) |
| `npm run build` | **PASS** |
| `npm run demo:smoke` | **PASS** |
| `npm run predeploy:check` | **PASS** |
| `npm run launch:check` | **PASS** (6 passed, 1 skipped: `external:qa` — `SITE_URL` not in `.env.local`) |
| `npm run external:qa` (workers.dev) | **FAIL** — RC-4C routes return 404; deploy latest build first |

**Note:** Run `external:qa` after `npm run deploy:sites`. Use workers.dev pre-DNS, then `SITE_URL=https://athletehouze.com` after custom domain binds.

---

## Production route verification (RC-4C)

Checked by `npm run external:qa` when `SITE_URL` is set:

| Route | Customer-facing |
|-------|-----------------|
| `/` | Yes |
| `/demo` | Yes |
| `/demo/walkthrough` | Yes |
| `/dashboard` | Yes |
| `/dashboard/passport` | Yes |
| `/dashboard/recruiter-map` | Yes |
| `/dashboard/recruiting-board` | Yes (+ board/drafts/plan suite) |
| `/ecosystem-demo` | Yes |
| `/investor-package` | Yes |
| `/api/healthz` | Yes |

`/dashboard/demand-crm` is **not** required customer-facing (founder/internal at `/founder/demand-crm`).

**Recruiting Board Builder external QA** (included in `external:qa`):

- Empty start/board/drafts/plan states are safe
- Optional mock/dev-seed session (no local Python by default)
- Fails on CSV/Python/`run.py`/path/contact-lake/operator leaks, mailto/tel/sms, auto-outreach copy, guarantee language
- Requires safety banner copy
- Engine mode contracts: missing external config → safe public error; production local engine blocked
- Optional live engine: `LIVE_RECRUITING_ENGINE_QA=true` + service URL/token (`npm run external:qa:live`)

**External QA:** run after deploy — workers.dev pre-DNS, apex post-DNS:

```powershell
$env:SITE_URL="https://athletehouze.com"
npm run external:qa
```

---

## Custom domain verification (BLOCKED)

| Route | Status | Result |
|-------|--------|--------|
| `https://athletehouze.com` | 200 wrong content | **FAIL** — parking / error page, not Worker |
| `https://www.athletehouze.com` | 522 / no DNS | **FAIL** — no `www` record |
| `https://athletehouze.com/investor-deck` | 522 | **FAIL** |
| `https://athletehouze.com/opengraph-image` | 522 | **FAIL** |

### Cloudflare zone status

| Check | Result |
|-------|--------|
| Zone active in Cloudflare | **PASS** |
| Nameservers on Cloudflare | **PASS** (`naomi`, `keenan`) |
| Worker custom domain attached | **FAIL** — error 100117 |
| Apex SSL certificate (edge) | **PASS** — HTTPS works; wrong origin |
| Conflicting apex A/AAAA removed | **FAIL** — still present |

---

## Copy / safety checklist

| Check | Result |
|-------|--------|
| No guaranteed-outcome claims in public components | **PASS** |
| Banned-claim scanner (`safety.ts`) in CI | **PASS** |
| `external:qa` scans deployed HTML for guarantee language | **PASS** (when SITE_URL set) |

---

## Remaining manual tasks

- [ ] Deploy latest RC-4C build
- [ ] Run `external:qa` on workers.dev, then on apex after DNS
- [ ] Delete apex A/AAAA on `athletehouze.com` in Cloudflare DNS (keep MX/TXT/SPF/DKIM/DMARC)
- [ ] Attach `athletehouze.com` + `www.athletehouze.com` custom domains to Worker
- [ ] Add www → apex 301 Redirect Rule
- [ ] Run `launch:check` with `SITE_URL=https://athletehouze.com`
- [ ] Update `SITE-HANDOFF.md` after apex external QA passes
- [ ] Browser form submission smoke test on custom domain
- [ ] Configure Resend secrets for lead notifications

---

## Known limitations

| Risk | Severity | Notes |
|------|----------|-------|
| Custom domain not routed | **High** | Apex DNS conflict; share workers.dev only |
| Wrangler OAuth cannot edit DNS | Medium | Use dashboard or API token with Zone.DNS Edit |
| `workers.dev` URL not branded | Low | Fine for demos until DNS fixed |
| Resend not configured | Low | Form still succeeds |

---

## Deploy reference

```powershell
cd "c:\Users\13109\Desktop\Athlete Houze"
npm run lint
npm run typecheck
npm run build:sites
npm run deploy:sites
```

After DNS fix:

```powershell
.\scripts\fix-custom-domain-dns.ps1   # requires CLOUDFLARE_API_TOKEN
npm run deploy:sites
```
