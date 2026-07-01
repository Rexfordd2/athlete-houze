# QA Report — Athlete Houze

**Date:** 2026-06-23  
**Scope:** Launch copy + custom-domain routing verification  
**Workers.dev URL:** https://athlete-houze.athlete-houze.workers.dev  
**Target production URL:** https://athletehouze.com *(blocked — DNS conflict)*

---

## Executive summary

**Site copy and workers.dev deployment are launch-ready.** Custom domain routing is **blocked**: `athletehouze.com` is active in Cloudflare but apex A/AAAA records still point to legacy parking origin. Worker custom-domain attach fails with Cloudflare error **100117**. Public apex URL serves wrong content. **Do not share `athletehouze.com` until DNS conflict is resolved.**

---

## Deployment

| Item | Value |
|------|-------|
| Status | **SUCCESS** (Worker) / **PARTIAL** (custom domains) |
| Version ID | `5acc2438-1ae9-444c-ad76-8ba195c40319` |
| Command | `npm run deploy:sites` |
| Build env | `NEXT_PUBLIC_SITE_URL=https://athletehouze.com` |

---

## Quality gates

| Gate | Result |
|------|--------|
| `npm run lint` | **PASS** |
| `npm run typecheck` | **PASS** |
| `npm run build:sites` | **PASS** |
| `npm run deploy:sites` | **PARTIAL** — Worker OK; custom-domain triggers fail (100117) |

---

## Production route verification (workers.dev)

| Route | Status | Result |
|-------|--------|--------|
| `/` | 200 | **PASS** |
| `/investor-deck` | 200 | **PASS** |
| `/opengraph-image` | 307 → 200 PNG | **PASS** |
| `/assets/investor-deck/01.png`–`15.png` | 200 (all 15) | **PASS** |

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

## Copy / UX checklist (workers.dev)

| Check | Result |
|-------|--------|
| Announcement bar slogan | **PASS** |
| Hero copy + CTAs | **PASS** |
| 6th-grade readability | **PASS** |
| No guaranteed-outcome claims | **PASS** |
| Campus areas + investor section | **PASS** |
| Metadata title/description | **PASS** |

---

## Remaining manual tasks

- [ ] Delete apex A/AAAA on `athletehouze.com` in Cloudflare DNS (keep MX/TXT/SPF/DKIM/DMARC)
- [ ] Attach `athletehouze.com` + `www.athletehouze.com` custom domains to Worker
- [ ] Add www → apex 301 Redirect Rule
- [ ] Re-run custom domain verification (see `DEPLOYMENT.md`)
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
