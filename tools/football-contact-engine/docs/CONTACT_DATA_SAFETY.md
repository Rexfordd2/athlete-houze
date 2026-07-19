# Contact Data Safety

## Trusted row requirements

Every contact row in exports must include:

- `source_url`
- `source_domain`
- `last_verified_at`
- `confidence`
- `contact_allowed`
- `notes`

**No source URL = no trusted row.**

## Blocked data categories

- Private minor data
- Parent contact data
- People-search databases
- Paid contact databases
- Social-only pages without official context
- Login-required or paywalled pages

## Fictional / sample rows

Demo rows must:

- Include "Sample" in `organization_name`
- Set `source_official=false` and `contact_allowed=false`
- Include `fictional demo row` in `notes`
- Never use invented emails that appear real

## Environment variables

Search enrichment may use:

- `BING_SEARCH_API_KEY`
- `SERPAPI_API_KEY`
- `TAVILY_API_KEY`
- `APIFY_TOKEN`
- `APIFY_GOOGLE_SEARCH_ACTOR_ID`

Never store raw secrets in output files or commit them to the repository.
