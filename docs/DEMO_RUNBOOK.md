# Founder Demo Runbook

Athlete Houze is the AI Growth Staff for the Modern Athlete. This runbook covers a founder-led external demo in a deployable read-only environment.

## Before You Start

1. Confirm deployment readiness at `/dashboard/deployment` — no blockers.
2. Confirm `/api/healthz` returns `ok: true` when DB is configured.
3. Use `APP_ENV=demo_readonly` unless you intentionally need writable demo mutations.
4. Never expose `DATABASE_URL`, API keys, or raw athlete graph JSON in screen shares.

## Local Demo Start

```bash
cp .env.demo.example .env.local
# Set DATABASE_URL to your local or preview database (placeholder only in repo)
npm run db:migrate
npm run db:seed
npm run dev
```

Open `http://localhost:3000/dashboard`.

## Recommended Route Order

1. **Command Center** — `/dashboard`  
   Momentum gauges, today's missions, AI Growth Staff panel.
2. **AI Growth Staff** — scroll orchestration on `/dashboard`  
   Houze GM recommendations and notification drafts (drafts only).
3. **Athlete Passport** — `/dashboard/passport`  
   Identity, readiness score, proof cards, assessment report, share-safe review.
4. **Pilot Proof** — `/dashboard/pilot-proof`  
   Assessment events, founding packages, sponsor readiness, funnel metrics.
5. **GTM Proof** — `/dashboard/gtm-proof`  
   Customer discovery, partner pipeline, commitments, outreach drafts.
6. **Public Share** — `/passport/share/[token]` if a published link exists.
7. **System Health** (optional operator) — `/dev/health` or `/api/healthz`.

## Founder Talk Track

- Open with the wedge: athlete assessment → passport → proof → pilot traction → GTM pipeline.
- Emphasize structure, documentation, and human review — not outcome guarantees.
- Show explicit-action UX: pages render read-only; mutations require deliberate clicks.
- Close with demo readiness score and what is still being validated.

## Parent Demo Track

Focus on development clarity, organized proof, and family-safe review workflows. Avoid recruiting guarantees or scholarship promises.

## Sponsor Demo Track

Focus on fit, proof layers, and campaign readiness documentation. Do not promise deals, revenue, or follower growth.

## Investor Demo Track

Focus on product wedge, pilot proof metrics, GTM pipeline structure, and operating system vision. Do not invent revenue or claim guaranteed market outcomes.

## What Not to Claim

- Guaranteed scholarships, NIL deals, offers, followers, money, or sponsor outcomes
- Injury prevention or performance guarantees
- Production-ready auth, payments, email, SMS, or CRM integrations
- Legal or compliance certifications the product does not have

## Handling Questions

- If asked about unavailable features: explain MVP scope and roadmap direction without overpromising.
- If asked about data privacy: explain share-safe passport links and redaction in public views.
- If asked to mutate live data in readonly demo: explain environment safety locks and offer localhost writable demo instead.

## Recording Feedback

Use the Demo Feedback panel on `/dashboard/demo` when mutations are enabled. Notes are redacted for PII/secrets. Prefer neutral, specific feedback over hype language.
