# Deployment — Athlete Houze

Investor-grade marketing site deployed via **OpenNext Cloudflare** to Cloudflare Workers.

## Stack (confirmed)

| Component | Value |
|-----------|-------|
| Runtime | **Cloudflare Workers** (`wrangler.jsonc`) |
| Adapter | **OpenNext** (`@opennextjs/cloudflare`, `open-next.config.ts`) |
| Build | `npm run build:sites` → `opennextjs-cloudflare build` |
| Deploy | `npm run deploy:sites` → `opennextjs-cloudflare deploy` |
| Worker name | `athlete-houze` |
| `workers_dev` | `true` (workers.dev URL remains active alongside custom domain) |

---

## Live deployment (current)

**For public demos, share only the workers.dev URL** until apex DNS is fixed. `athletehouze.com` is not serving this app today.

| Item | Value |
|------|-------|
| **Target production URL** | https://athletehouze.com |
| **Workers.dev URL (healthy)** | https://athlete-houze.athlete-houze.workers.dev |
| **Custom domain status** | **BLOCKED** — apex DNS conflict (error 100117) |
| **Cloudflare zone** | **ACTIVE** — `athletehouze.com` (`622498acf3266601b5633e10481c1f93`) |
| **Nameservers** | `naomi.ns.cloudflare.com`, `keenan.ns.cloudflare.com` |
| **Worker name** | `athlete-houze` |
| **Cloudflare account** | rexguydemaz@gmail.com (`f484fa199f4b19ae0aa2fe29f35c6e34`) |
| **Latest version ID** | `5acc2438-1ae9-444c-ad76-8ba195c40319` |
| **Deployed** | 2026-06-23 (copy + custom-domain routing attempt) |

### Production env var (build time)

```env
NEXT_PUBLIC_SITE_URL=https://athletehouze.com
```

Baked into OpenNext output at build time. Metadata, canonical URLs, and Open Graph image URLs resolve to `https://athletehouze.com`.

### Production route verification (workers.dev — testing only)

**Workers.dev is for pre-production QA only.** Canonical production URL: `https://athletehouze.com` (blocked until DNS checklist passes).

RC-4C customer-facing routes are checked by `npm run external:qa` (see [Production customer-facing routes](#production-customer-facing-routes-rc-4c)). Last manual spot-check: 2026-06-23 — `/`, `/investor-deck`, `/opengraph-image` on workers.dev.

### Custom domain verification (blocked — 2026-06-23)

| URL | Status | Notes |
|-----|--------|-------|
| `https://athletehouze.com` | **200 (wrong content)** | Cloudflare edge OK; origin still old parking page |
| `https://www.athletehouze.com` | **522 / NXDOMAIN** | No `www` DNS record exists |
| `https://athletehouze.com/investor-deck` | **522** | Not routed to Worker |
| `https://athletehouze.com/opengraph-image` | **522** | Not routed to Worker |

**Do not share `https://athletehouze.com` publicly until external QA passes on the custom domain.** Use workers.dev for demos until then.

---

## Custom domain production checklist (RC-4C)

Complete in order. Do **not** announce `athletehouze.com` as live until every step passes.

1. [ ] **Deploy latest RC-4C build** — `npm run build:sites` then `npm run deploy:sites`
2. [ ] **Verify Workers/preview URL** — `https://athlete-houze.athlete-houze.workers.dev` (testing only; not branded)
3. [ ] **Add `athletehouze.com` custom domain** — Workers & Pages → `athlete-houze` → Domains & Routes
4. [ ] **Add `www.athletehouze.com`** — same panel; optional **301 redirect** to apex via Redirect Rule
5. [ ] **Preserve email DNS** — keep MX, SPF, DKIM, DMARC, and verification TXT records
6. [ ] **Remove only conflicting website routing records** — apex A/AAAA (and parking CNAMEs); do not touch email records
7. [ ] **Confirm `/api/healthz`** — returns safe JSON (`ok`, no secrets)
8. [ ] **Run external QA** (see [SITE_URL for QA](#site_url-for-external-qa) below)
9. [ ] **Run launch check** — `npm run launch:check`
10. [ ] **Update `SITE-HANDOFF.md`** — record pass/fail, date, and version ID after external QA passes

### Production customer-facing routes (RC-4C)

Must return **200** (or documented safe redirect) on the production host:

| Route | MVP surface |
|-------|-------------|
| `/` | Landing |
| `/demo` | Public demo hub |
| `/demo/walkthrough` | Demo walkthrough |
| `/dashboard` | Command center |
| `/dashboard/passport` | Athlete Passport |
| `/dashboard/recruiter-map` | Recruiter Map / Opportunity Graph |
| `/ecosystem-demo` | Ecosystem vision |
| `/investor-package` | Investor package |
| `/api/healthz` | Health check |

`/dashboard/demand-crm` is **not** customer-facing (founder/internal only at `/founder/demand-crm`).

Verified locally by `npm run external:qa` when `SITE_URL` is set.

---

## SITE_URL for external QA

`SITE_URL` is the **public HTTPS origin** used by `npm run external:qa` and optionally `npm run launch:check`. It is separate from `NEXT_PUBLIC_SITE_URL` (build-time metadata).

**Bash:**

```bash
SITE_URL=https://athletehouze.com npm run external:qa
SITE_URL=https://athletehouze.com npm run launch:check
```

**PowerShell:**

```powershell
$env:SITE_URL="https://athletehouze.com"
npm run external:qa
npm run launch:check
```

Run against **workers.dev** first if the custom domain is not bound yet:

```powershell
$env:SITE_URL="https://athlete-houze.athlete-houze.workers.dev"
npm run external:qa
```

After DNS binding, re-run with `SITE_URL=https://athletehouze.com`. `launch:check` skips `external:qa` when `SITE_URL` is unset.

---

## Custom domain DNS conflict (error 100117)

Worker deploy succeeds, but custom-domain triggers fail with:

> Hostname `athletehouze.com` already has externally managed DNS records (A, CNAME, etc). Delete them first or try a different hostname.

### Confirmed DNS state (public lookup, 2026-06-23)

| Record | Status | Action |
|--------|--------|--------|
| **Zone in Cloudflare** | **Active** | No change |
| **Nameservers** | Cloudflare (`naomi`, `keenan`) | No change |
| **`@` A** | **Proxied** → `104.21.32.254`, `172.67.188.102` | **DELETE** (legacy parking origin behind proxy) |
| **`@` AAAA** | **Proxied** → Cloudflare IPv6 | **DELETE** (conflicts with Worker custom domain) |
| **`www`** | **Missing** | Will be created when custom domain attaches |
| **MX** | Not visible in public lookup | **KEEP** — do not delete |
| **TXT / SPF / DKIM / DMARC** | Not visible in public lookup | **KEEP** — do not delete |

Public `athletehouze.com` currently serves a registrar parking / error page (“Do Not Sell…” / “Page cannot be displayed”), not the Athlete Houze Worker.

### Fix — Cloudflare Dashboard (recommended)

1. **DNS** → `athletehouze.com` → **Records**
2. **Delete only** conflicting apex records:
   - All **A** records on `athletehouze.com`
   - All **AAAA** records on `athletehouze.com`
   - Any **CNAME** on `athletehouze.com` or `www.athletehouze.com` pointing to parking / old hosting
3. **Do not delete**: MX, TXT, SPF, DKIM, DMARC, or email-routing records
4. **Workers & Pages** → `athlete-houze` → **Settings** → **Domains & Routes** → **Add** → **Custom domain**:
   - `athletehouze.com`
   - `www.athletehouze.com`
5. Cloudflare provisions SSL certificates automatically for attached custom domains
6. Redeploy (optional, routes already in `wrangler.jsonc`):

```powershell
cd "c:\Users\13109\Desktop\Athlete Houze"
npm run deploy:sites
```

### Fix — scripted (requires API token)

Wrangler OAuth has `zone:read` only and cannot delete DNS records. Use a token with **Zone → DNS → Edit**:

```powershell
$env:CLOUDFLARE_API_TOKEN = "your-token-with-zone-dns-edit"
.\scripts\fix-custom-domain-dns.ps1
npm run deploy:sites
```

### `www` → apex redirect (recommended)

After `www` custom domain is attached, add a **Redirect Rule** (safest):

1. **Rules** → **Redirect Rules** → **Create rule**
2. **Name:** `WWW to apex`
3. **When:** Hostname equals `www.athletehouze.com`
4. **Then:** Static redirect to `https://athletehouze.com` — **301**

This keeps one canonical URL for SEO and sharing.

### `wrangler.jsonc` (infra-as-code)

Custom domains are enabled in config:

```jsonc
"routes": [
  { "pattern": "athletehouze.com", "custom_domain": true },
  { "pattern": "www.athletehouze.com", "custom_domain": true }
]
```

Deploy will attach domains automatically once conflicting DNS records are removed.

### Post-fix verification checklist

- [ ] `https://athletehouze.com` loads Athlete Houze homepage (200, `server: cloudflare`)
- [ ] `https://athletehouze.com/investor-deck` returns 200
- [ ] `https://athletehouze.com/opengraph-image` returns 307 → brand PNG
- [ ] `https://www.athletehouze.com` redirects to apex (301) or loads site
- [ ] Page source shows `canonical` and `og:image` on `https://athletehouze.com`
- [ ] LinkedIn/X OG card preview on custom domain

---

## Prerequisites

- Node.js 20+
- npm
- [Wrangler](https://developers.cloudflare.com/workers/wrangler/) authenticated (`npx wrangler login`)
- Investor deck assets at `public/assets/investor-deck/01.png`–`15.png`
- `.env.local` (copy from `.env.example`)

---

## Environment variables

Create `.env.local` from `.env.example`:

```env
NEXT_PUBLIC_SITE_URL=https://athletehouze.com
RESEND_API_KEY=
INVESTOR_NOTIFICATION_EMAIL=
RESEND_FROM_EMAIL=Athlete Houze <briefing@athletehouze.com>
```

| Variable | Required | Purpose |
|----------|----------|---------|
| `NEXT_PUBLIC_SITE_URL` | **Yes (prod build)** | Metadata, Open Graph, canonical URLs |
| `RESEND_API_KEY` | Optional | Investor lead email notifications |
| `INVESTOR_NOTIFICATION_EMAIL` | Optional | Lead notification recipient |
| `RESEND_FROM_EMAIL` | Optional | Verified sender for production |

Set production secrets:

```bash
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put INVESTOR_NOTIFICATION_EMAIL
```

**Secrets are not committed.** `.env.local` and `.env*` are in `.gitignore`.

---

## Build

Production uses **Webpack** (`next build --webpack`) for OpenNext/Cloudflare compatibility.

```bash
npm install
npm run lint
npm run typecheck
npm run build:sites
```

### Windows build note

If the project path contains spaces (e.g. `Athlete Houze`), build from `C:\temp\athlete-houze` and copy `.open-next/` back:

```powershell
robocopy "c:\Users\13109\Desktop\Athlete Houze" "C:\temp\athlete-houze" /MIR /XD node_modules .next .open-next .git
Copy-Item "c:\Users\13109\Desktop\Athlete Houze\.env.local" "C:\temp\athlete-houze\.env.local" -Force
cd C:\temp\athlete-houze
npm run build:sites
robocopy "C:\temp\athlete-houze\.open-next" "c:\Users\13109\Desktop\Athlete Houze\.open-next" /MIR
```

---

## Deploy

```powershell
cd "c:\Users\13109\Desktop\Athlete Houze"
npm run deploy:sites
```

---

## Post-deploy checklist

- [x] Worker live at `athlete-houze.athlete-houze.workers.dev`
- [x] `/`, `/investor-deck`, `/opengraph-image` verified on workers.dev
- [x] All 15 deck slides load
- [x] `NEXT_PUBLIC_SITE_URL=https://athletehouze.com` set and rebuilt
- [x] Metadata/canonical/OG URLs use `https://athletehouze.com`
- [x] Zone `athletehouze.com` active in Cloudflare
- [x] Nameservers on Cloudflare
- [ ] **Delete conflicting apex A/AAAA DNS records**
- [ ] **Attach Worker custom domains** (`athletehouze.com`, `www.athletehouze.com`)
- [ ] **Configure www → apex redirect** (Redirect Rule)
- [ ] Verify all four custom-domain routes
- [ ] Set Resend secrets for lead email notifications
- [ ] LinkedIn/X OG preview on custom domain
- [ ] Live form submission smoke test in browser

---

## Codex Sites / OpenNext notes

- Build command: `npm run build:sites`
- Deploy command: `npm run deploy:sites`
- Worker name: `athlete-houze` (`wrangler.jsonc`)
- `workers_dev: true`
- Compatibility: `nodejs_compat` enabled
