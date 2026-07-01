# Release Checklist — Athlete Houze

**Status:** **PUBLISHED** (workers.dev) — custom domain **BLOCKED**  
**Date:** 2026-06-23  
**Workers.dev URL:** https://athlete-houze.athlete-houze.workers.dev  
**Target production URL:** https://athletehouze.com *(DNS conflict)*  
**Version:** `5acc2438-1ae9-444c-ad76-8ba195c40319`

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

## Production verification (workers.dev)

| Route | Status |
|-------|--------|
| `/` | **200** |
| `/investor-deck` | **200** |
| `/opengraph-image` | **307 → 200** |
| Deck slides `01.png`–`15.png` | **200** (all 15) |

| Metadata check | Status |
|----------------|--------|
| Canonical → `https://athletehouze.com` | **PASS** |
| OG image → `https://athletehouze.com/...` | **PASS** |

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

- [ ] Delete apex A/AAAA on `athletehouze.com` (keep MX/TXT/SPF/DKIM/DMARC)
- [ ] Attach Worker custom domains in dashboard
- [ ] Add www → apex 301 Redirect Rule
- [ ] Verify all four custom-domain routes with valid HTTPS
- [ ] Configure Resend for lead email notifications
- [ ] Browser form submission test on custom domain
- [ ] Social OG preview on custom domain

---

## Investor-demo verdict

**Safe to show investors** on `https://athlete-houze.athlete-houze.workers.dev`.

**Not safe to share publicly** on `https://athletehouze.com` until custom domain verification passes.
