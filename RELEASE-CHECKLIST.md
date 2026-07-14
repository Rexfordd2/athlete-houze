# Release Checklist — Athlete Houze (RC-4C)

**Status:** **PUBLISHED** (workers.dev) — custom domain **BLOCKED**  
**Date:** 2026-07-07  
**Workers.dev URL (testing only):** https://athlete-houze.athlete-houze.workers.dev  
**Target production URL:** https://athletehouze.com *(DNS conflict — do not share publicly until external QA passes)*

---

## Stack confirmation

| Component | Confirmed |
|-----------|-----------|
| Cloudflare Workers | **Yes** (`wrangler.jsonc`) |
| OpenNext output | **Yes** (`@opennextjs/cloudflare`) |
| `npm run build:sites` | **Yes** |
| `npm run deploy:sites` | **Yes** |
| Custom domain routes in `wrangler.jsonc` | **Yes** |

---

## Deployment status

| Step | Result |
|------|--------|
| `npm run lint` | **PASS** |
| `npm run typecheck` | **PASS** |
| `npm run build:sites` | **PASS** |
| `npm run deploy:sites` (Worker upload) | **PASS** |
| Custom domain triggers | **FAIL** — error 100117 |

---

## Production verification (RC-4C routes)

Run after deploy with `SITE_URL` set (workers.dev pre-DNS, apex post-DNS):

```powershell
$env:SITE_URL="https://athlete-houze.athlete-houze.workers.dev"
npm run external:qa
```

| Route | Required |
|-------|----------|
| `/` | **Yes** |
| `/demo` | **Yes** |
| `/demo/walkthrough` | **Yes** |
| `/dashboard` | **Yes** |
| `/dashboard/passport` | **Yes** |
| `/dashboard/recruiter-map` | **Yes** |
| `/ecosystem-demo` | **Yes** |
| `/investor-package` | **Yes** |
| `/api/healthz` | **Yes** |

| Metadata check | Status |
|----------------|--------|
| Canonical → `https://athletehouze.com` | **PASS** (build-time) |
| OG image → `https://athletehouze.com/...` | **PASS** (build-time) |

---

## Custom domain verification (BLOCKED)

| Route | Status |
|-------|--------|
| `https://athletehouze.com` | **FAIL** — wrong content (parking) |
| `https://www.athletehouze.com` | **FAIL** — no DNS / 522 |
| `https://athletehouze.com/investor-deck` | **FAIL** — 522 |
| `https://athletehouze.com/opengraph-image` | **FAIL** — 522 |

| Infrastructure | Status |
|----------------|--------|
| Zone active in Cloudflare | **PASS** |
| Nameservers on Cloudflare | **PASS** |
| Apex A/AAAA conflict removed | **FAIL** |
| Worker custom domains attached | **FAIL** |
| SSL on apex (edge) | **PASS** (cert valid; wrong origin) |

See `DEPLOYMENT.md` for DNS fix steps.

---

## Deploy command

```powershell
cd "c:\Users\13109\Desktop\Athlete Houze"
npm run deploy:sites
```

---

## Manual tasks remaining

- [ ] Deploy latest RC-4C build (`npm run build:sites` + `npm run deploy:sites`)
- [ ] Verify workers.dev with `external:qa`
- [ ] Delete apex A/AAAA on `athletehouze.com` (keep MX/TXT/SPF/DKIM/DMARC)
- [ ] Attach Worker custom domains in dashboard
- [ ] Add www → apex 301 Redirect Rule
- [ ] Run `external:qa` + `launch:check` with `SITE_URL=https://athletehouze.com`
- [ ] Update `SITE-HANDOFF.md` after apex QA passes
- [ ] Configure Resend for lead email notifications
- [ ] Browser form submission test on custom domain

---

## Investor-demo verdict

**Safe to show investors** on `https://athlete-houze.athlete-houze.workers.dev`.

**Not safe to share publicly** on `https://athletehouze.com` until custom domain verification passes.
