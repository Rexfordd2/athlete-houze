# Workers AI (preview)

Athlete Houze preview uses **Cloudflare Workers AI** as the primary free AI provider for Recruit Fit / Message Studio coaching.

## Preview configuration

`wrangler.preview.jsonc` (Worker: `athlete-houze-football-beta-preview`):

- `ai.binding = "AI"` — native Worker binding (`env.AI.run`)
- `AI_PROVIDER=workers_ai`
- `STRICT_AI_PROVIDER=true`
- `WORKERS_AI_PRIMARY_MODEL=@cf/meta/llama-3.3-70b-instruct-fp8-fast`
- `WORKERS_AI_FAST_MODEL=@cf/meta/llama-3.1-8b-instruct-fast`
- `WORKERS_AI_REASONING_MODEL=@cf/deepseek-ai/deepseek-r1-distill-qwen-32b` (evaluated alternative; not the automatic default)

Production `wrangler.jsonc` does **not** declare an AI binding.

## Runtime access

OpenNext does not expose bindings through `process.env`. The provider resolves:

`getCloudflareContext({ async: true }).env.AI`

No separate Cloudflare API token is required for athlete-facing inference on the preview Worker.

Authenticated integrity proof (no secrets): `GET /api/ai/provider-proof`

## Provider policy

1. `workers_ai` (preview default)
2. No silent mock fallback when a live provider is requested
3. Optional operator switch: `AI_PROVIDER=openai` + `OPENAI_API_KEY` (never auto-called alongside Workers AI for the same athlete request)
4. At most one bounded retry on transient provider errors (never on quota / binding / JSON-mode failures)

Mock responses are never shown as live AI.

## Usage controls

- Max one active AI request per message
- 8 assists / athlete / hour
- 20 assists / athlete / day
- No generation on page load or refresh
- Idempotent audits; bounded prompt/output
- Fast model for minor rewrites; primary for high-value fit/message work
- Request timeout: 45s (`AI_REQUEST_TIMEOUT_MS` / `WORKERS_AI_TIMEOUT_MS`)

When the **Cloudflare free Workers AI allocation** is exhausted, athletes see:

> AI coaching has reached today’s preview capacity. Your message is saved and you can continue writing.

When the **application athlete hour/day limit** is reached, athletes see:

> AI coaching has reached your current usage limit. Your message is saved and you can continue writing.

Internal `quotaClass` distinguishes these (never exposed as billing details).

## Privacy

Only minimized recruiting context is sent (no DOB, home address, private phones, parent contacts, medical/financial data). Audits store provider/model/operation/latency/usage/safety — not full student messages or chain of thought.
