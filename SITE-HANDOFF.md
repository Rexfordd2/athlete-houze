# Site Handoff — Athlete Houze

**Status:** **LIVE on workers.dev** — custom domain blocked by DNS conflict  
**Date:** 2026-06-23

---

## Live site

| Item | Value |
|------|-------|
| **Target production URL** | https://athletehouze.com *(not routed to Worker yet)* |
| **Healthy Worker URL** | https://athlete-houze.athlete-houze.workers.dev |
| **Worker** | `athlete-houze` |
| **Version** | `5acc2438-1ae9-444c-ad76-8ba195c40319` |
| **Build env** | `NEXT_PUBLIC_SITE_URL=https://athletehouze.com` |

---

## Stack

- **Cloudflare Workers** + **OpenNext** (`@opennextjs/cloudflare`)
- Build: `npm run build:sites`
- Deploy: `npm run deploy:sites`

---

## What passed (workers.dev — verified 2026-06-23)

- All routes: `/` (200), `/investor-deck` (200), `/opengraph-image` (307→PNG)
- All 15 deck slides return 200
- Launch copy: announcement bar, hero, platform section, campus areas, investor CTA
- Metadata/canonical/OG URLs point to `https://athletehouze.com`
- Form works without Resend env vars (returns success + deck URL)

---

## Custom domain status

**BLOCKED — not safe to share publicly.**

| Item | Status |
|------|--------|
| Zone in Cloudflare | **Active** (`athletehouze.com`) |
| Nameservers | Cloudflare (`naomi.ns.cloudflare.com`, `keenan.ns.cloudflare.com`) |
| Worker custom domains | **Not attached** (error 100117) |
| Apex DNS | **Conflicting A/AAAA** — legacy parking origin |
| `www` DNS | **Missing** |
| Public apex content | Wrong (parking / error page) |

### Root cause

Cloudflare error **100117**: apex has externally managed A/AAAA records. Worker cannot attach until those records are deleted. Email records (MX, TXT, SPF, DKIM, DMARC) must be kept.

### Fix (≈5 minutes in dashboard)

1. **DNS** → delete A + AAAA on `athletehouze.com` only
2. **Workers & Pages** → `athlete-houze` → **Domains & Routes** → add `athletehouze.com` and `www.athletehouze.com`
3. **Rules** → **Redirect Rules** → `www.athletehouze.com` → `https://athletehouze.com` (301)
4. Run `npm run deploy:sites` and verify four routes in `DEPLOYMENT.md`

Full steps: `DEPLOYMENT.md` → “Custom domain DNS conflict (error 100117)”.

---

## What still needs manual setup

1. **Delete conflicting apex DNS** — A/AAAA on `@` (keep email records)
2. **Attach Worker custom domains** — dashboard or redeploy after DNS fix
3. **www redirect** — 301 to apex via Redirect Rule
4. **Post-DNS verification** — all four custom-domain routes
5. **Resend email** — optional Wrangler secrets for lead notifications
6. **Live form test** — submit once on `athletehouze.com` after DNS fix

---

## Deploy commands

```powershell
cd "c:\Users\13109\Desktop\Athlete Houze"
npm run lint
npm run typecheck
npm run build:sites
npm run deploy:sites
```

---

## Investor-demo verdict

**Safe to show investors** on `https://athlete-houze.athlete-houze.workers.dev`.

**Not safe to share** `https://athletehouze.com` until custom domain verification passes.
