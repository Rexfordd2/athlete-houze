# Recruiting Message Studio

Athlete-facing workspace at `/dashboard/recruiting-board/drafts` (stable URL).

## Persistence

Additive migration `0019_recruiting_message_studio` creates:

- `recruiting_messages` — athlete-owned workspace per session target
- `recruiting_message_versions` — version history
- `recruiting_message_ai_audits` — safe AI metrics (no full prompts)

Does **not** mutate `recruiting_board_drafts` engine package rows.

## Safety

- Copy-only; no automatic send, bulk, or mail merge
- One school at a time
- AI uses server-side provider only; athlete must accept suggestions
- Live preview shows real OpenAI or a clear unavailable message (no fake AI)

## Preview migration

Apply `0019_recruiting_message_studio.sql` only on preview DBs already at journal head `0018`. Do not run on production without review. Empty-DB full migrate remains historically blocked around `0002`/`0003`.
