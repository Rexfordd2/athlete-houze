# Athlete Houze — The Virtual Performance Campus

Investor-grade marketing site for the Athlete Houze ecosystem: a luxury digital destination with nine integrated districts, an interactive 3D campus map, HUD telemetry, and investor deck flow.

## Stack

- Next.js 16 (App Router) · React 19 · TypeScript
- Tailwind CSS 4 · Framer Motion · React Three Fiber / Drei
- Deployed via [OpenNext Cloudflare](https://opennext.js.org/cloudflare) (`@opennextjs/cloudflare`)

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Quality gates

Run before shipping changes:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```

## Autopilot MVP environment

For dashboard / agent demo mode, configure in `.env.local`:

```env
DATABASE_URL=postgresql://...
DEMO_ATHLETE_ID=00000000-0000-4000-8000-000000000001
AI_PROVIDER=mock
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
STRICT_AI_PROVIDER=false
```

`AI_PROVIDER=mock` runs deterministic agent stubs without an API key. Set `AI_PROVIDER=openai` and `OPENAI_API_KEY` when ready to test the OpenAI scaffold.

## Cloudflare deployment

1. Copy `.env.example` to `.env.local` and set variables:

   - `NEXT_PUBLIC_SITE_URL` — production URL for metadata / Open Graph
   - `RESEND_API_KEY` — optional, for investor lead email notifications
   - `INVESTOR_NOTIFICATION_EMAIL` — optional recipient for leads

2. Preview locally (Workers runtime):

   ```bash
   npm run preview:sites
   ```

3. Deploy to Cloudflare Workers:

   ```bash
   npm run deploy:sites
   ```

Requires [Wrangler](https://developers.cloudflare.com/workers/wrangler/) authentication (`wrangler login`).

## External Demo

Founder-led read-only demo (not full production):

| Route | Description |
|-------|-------------|
| [/demo](https://athlete-houze.vercel.app/demo) | Public-safe founder demo |
| [/investor-package](https://athlete-houze.vercel.app/investor-package) | Deck-aligned investor proof package |

Deploy and verify: [docs/VERCEL_DEPLOYMENT.md](docs/VERCEL_DEPLOYMENT.md), [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md), [docs/EXTERNAL_DEMO_LAUNCH_REPORT.md](docs/EXTERNAL_DEMO_LAUNCH_REPORT.md).

Environment posture: `APP_ENV=demo_readonly`, mutations/reset disabled, `AI_PROVIDER=mock`. Momentum, not magic — no outcome guarantees.

## Routes

| Route | Description |
|-------|-------------|
| `/` | Virtual Performance Campus — hero, campus map, nine districts, investor CTA |
| `/investor-deck` | Slide viewer for the investor deck (noindex) |

## Project structure

```
src/app/           App Router pages, layout, server actions
src/components/    Campus, hero, buildings, HUD, investor UI
src/lib/           District data (buildings.ts), motion variants
public/assets/     Brand sheet, investor deck slides
```

District names and copy live in `src/lib/buildings.ts` — the single source of truth for the nine-district ecosystem.

## Documentation

- [DEPLOYMENT.md](DEPLOYMENT.md) — build, env vars, Cloudflare publish steps
- [QA-REPORT.md](QA-REPORT.md) — pre/post-fix QA checklist
- [SITE-HANDOFF.md](SITE-HANDOFF.md) — session changelog

## Investor deck assets

Place 15 PNG slides at `public/assets/investor-deck/01.png` through `15.png`. Titles are defined in `src/lib/investor-deck.ts`.
