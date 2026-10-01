# Recruiting Message Studio

Athlete-facing workspace at `/dashboard/recruiting-board/drafts` (stable URL). Message Studio is a primary athlete-nav destination. Direct entry without `?session=` resumes the single authorized recruiting session, or shows a session picker / empty state. It does not redirect to FitMap and never opens another athlete's session.

Copy is not send. An approved Passport link can be inserted only when it is owned, published, unexpired, and unrevoked.

## Persistence

Additive migration `0019_recruiting_message_studio` creates:

- `recruiting_messages` — athlete-owned workspace per session target
- `recruiting_message_versions` — version history
- `recruiting_message_ai_audits` — safe AI metrics (no full prompts)

Does **not** mutate `recruiting_board_drafts` engine package rows.

## Safety

- Copy-only; no automatic send, bulk, or mail merge
- One school at a time
- Deterministic Recruit Fit Brief before AI outreach help
- Claim ledger maps factual sentences to verified evidence
- Preview AI uses Cloudflare Workers AI via native `env.AI` binding + strict JSON Schema
- OpenAI Responses API remains an optional operator provider (`AI_PROVIDER=openai` + key) — not the preview default
- Athlete must accept suggestions; guardian/human checklists are never AI-marked
- Live preview shows real Workers AI or: "AI coaching is temporarily unavailable. Your message is saved and you can continue writing."
- Never present mock AI as live AI
- Athlete assist limits (enforced): 8 / hour and 20 / day; one active request per message

## Fit Intelligence

- Hard constraints fail closed (level conflict cannot be hidden by soft scores)
- Soft dimensions scored separately; contact readiness is not competitive proof
- Fit tiers: Strong Evidence Fit · Promising Fit · Possible Fit — Research First · Not Currently Supported
- Campaign stages are suggested timing only; generate next stage after outcome logging

## Preview migration

Apply `0019_recruiting_message_studio.sql` only on preview DBs already at journal head `0018`. Do not run on production without review. Empty-DB full migrate remains historically blocked around `0002`/`0003`.
