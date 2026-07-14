# Site Handoff — Athlete Houze (RC-4C)

**Status:** **LIVE on workers.dev** — custom domain blocked by DNS conflict  
**Date:** 2026-07-07 (production domain prep)  
**Product:** Football Opportunity Graph / athlete growth MVP

---

## Live site

| Item | Value |
|------|-------|
| **Target production URL** | https://athletehouze.com *(not routed to Worker yet — do not share publicly)* |
| **Workers.dev URL (testing only)** | https://athlete-houze.athlete-houze.workers.dev |
| **Worker** | `athlete-houze` |
| **Build env** | `NEXT_PUBLIC_SITE_URL=https://athletehouze.com` |
| **QA env** | `SITE_URL=https://athletehouze.com` (after DNS bind) or workers.dev (pre-DNS) |

---

## Stack

- **Cloudflare Workers** + **OpenNext** (`@opennextjs/cloudflare`)
- Build: `npm run build:sites`
- Deploy: `npm run deploy:sites`

---

## What passed (workers.dev — testing only)

RC-4C customer-facing routes are verified by `npm run external:qa` when `SITE_URL` is set. Core checks from prior deploy:

- Metadata/canonical/OG URLs point to `https://athletehouze.com`
- Form works without Resend env vars (returns success + deck URL)

### RC-4C production routes (must pass on apex after DNS)

| Route | Surface |
|-------|---------|
| `/` | Landing |
| `/demo` | Public demo hub |
| `/demo/walkthrough` | Walkthrough |
| `/dashboard` | Command center |
| `/dashboard/passport` | Athlete Passport |
| `/dashboard/recruiter-map` | Recruiter Map / Opportunity Graph |
| `/ecosystem-demo` | Ecosystem vision |
| `/investor-package` | Investor package |
| `/api/healthz` | Health check |

`/dashboard/demand-crm` is founder/internal only — not customer-facing.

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
4. Run `npm run deploy:sites`, then external QA:

```powershell
$env:SITE_URL="https://athletehouze.com"
npm run external:qa
npm run launch:check
```

5. Update this file after external QA passes on apex.

Full steps: `DEPLOYMENT.md` → “Custom domain production checklist (RC-4C)”.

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
