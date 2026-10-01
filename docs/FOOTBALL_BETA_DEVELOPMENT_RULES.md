# Football-First Beta Development Rules

Canonical operating rules for completing the football-first Athlete Houze beta through **additive** development.

Cursor always-apply mirror: `.cursor/rules/football-beta-development.mdc`.

These rules sit **alongside** (do not replace):

- `AGENTS.md` / `CLAUDE.md` — Next.js version-specific guidance
- `docs/SAFETY_AND_TRUST_RULES.md` — public claims, privacy, demo trust
- `tools/football-contact-engine/docs/*` — outreach, contact safety, verification policies

If guidance conflicts, prefer the **stricter** privacy, safety, draft-only, and non-refactoring constraint.

---

## Project objective

Complete the football-first Athlete Houze beta through additive development of:

1. A stable Recruiting Board
2. College Fit decision conversion
3. One clear weekly next-action system
4. Durable Athlete Graph data
5. Progressive profile enrichment
6. Public football recruiting lead magnet
7. Eight-domain Athlete Journey
8. Parent, coach, trainer, and operator collaboration
9. Evidence-based engagement stages
10. Polished athlete and parent experience
11. Evidence-controlled investor presentation
12. Youth privacy and production hardening
13. Production QA and deployment

---

## Non-refactoring contract

### Preserve

- Current framework
- Current routing framework
- Current database provider
- Current ORM and migration conventions
- Current authentication approach
- Current deployment provider
- Current design system — its tokens, primitives, and visual language. The
  2026-09-06 product-cleanup decision authorizes reorganizing **layout,
  navigation, and page composition** for the retained tools using these same
  primitives; it does not authorize a new design system, a new UI library, or
  new visual language. See [Authorized narrow refactor](#authorized-narrow-refactor-2026-09-06).
- Current recruiting-session workflow
- Current contact-engine integration
- Current engine package contracts
- Current verification gates
- Current draft-only outreach restrictions
- Current safety protections
- All working routes and bookmarked URLs

### Prohibited unless a later prompt explicitly authorizes

- Replacing the application architecture
- Replacing authentication
- Replacing the ORM or database
- Switching hosting platforms
- Reorganizing folders for cleanliness
- Renaming or moving working modules
- Rewriting working components — except the navigation, duplicate summary, and
  entry-point components named in [Authorized narrow refactor](#authorized-narrow-refactor-2026-09-06)
- Changing football-contact-engine ranking or matching
- Changing external-engine file or API contracts
- Introducing a new state-management framework
- Installing unnecessary dependencies
- Performing unrelated cleanup
- Resolving unrelated technical debt
- Weakening or deleting tests
- Silently changing API contracts
- Presenting fictional data as live data
- Adding automated email, SMS, or recruiting outreach
- Exposing private athlete information publicly

### Allowed

- Narrow bug fixes
- Additive routes
- Backwards-compatible redirects
- Additive components
- Additive database migrations using existing conventions
- Feature-specific services and repositories
- Deterministic helper functions
- Permission filters
- Feature-specific tests
- Documentation
- Accessibility and mobile corrections
- Safe empty and error states

---

## Authorized narrow refactor (2026-09-06)

The 2026-09-06 product-cleanup decision is the "later prompt" the Prohibited
list refers to. It is **narrowly scoped** and it adds a carve-out without
removing any other rule: every constraint not listed here still applies in
full, including the stricter-wins rule.

### What is authorized

Refactoring the **UI, navigation, duplicate summaries, and entry points** of
the retained customer tools:

- Home, Recruiting Board, Recruiting FitMap, Athlete Graph, Intelligence,
  Athlete Passport, AI Autopilot, Parent/Coach Board, Highlight Library
- The opening marketing page and the investor presentation, for spacing,
  hierarchy, chapter navigation, and CTAs only
- Collapsing duplicate navigation registries into one customer tool registry,
  which intentionally reintroduces breakpoint-specific rendering (a persistent
  desktop sidebar plus a compact mobile drawer)
- Removing deprecated surfaces from customer navigation
- The functional repairs the retained tools need to actually work, including
  replacing demo mutation gates with real ownership and relationship
  authorization on customer paths

### What is still prohibited

Unchanged from the Prohibited list — the carve-out does not touch any of these:

- Replacing the framework, Clerk, Neon/Postgres, Drizzle, or Cloudflare/OpenNext
- Changing matching or ranking contracts, or external-engine file/API contracts
- Weakening privacy controls or youth protections
- Enabling `ENABLE_DEMO_MUTATIONS` or `ENABLE_OPERATOR_UI`
- Enabling live Stripe checkout
- Automated email, SMS, or recruiting outreach
- Presenting fictional data as live
- Weakening or deleting safety, ownership, query-filtering, or
  no-operator-leak assertions

### Data is never deleted to satisfy this decision

Removing a surface from navigation is **not** permission to delete its route or
its data. Athlete records, recruiting sessions, verification history, shortlist
decisions, reports, consent records, and existing fulfillment commitments are
retained. Deprecated customer surfaces keep working URLs through the existing
alias redirects.

### Test assertions superseded

Product assertions that encoded the previous information architecture were
updated to the new acceptance criteria — specifically the single-hamburger
navigation shape, the exact retained-tool list, and the assertions that
Recruiting Board and Athlete Passport stay off customer navigation. Every
ownership, query-filtering, and no-operator-leak assertion in
`src/lib/athlete-houze/athlete-nav.test.ts` was kept intact.

---

## Mandatory workflow for every phase

### Before editing

1. Read the relevant repository code and project documentation.
2. State the current behavior.
3. Identify the nearest safe extension point.
4. List the exact files expected to change.
5. State whether a migration is required.
6. State whether any public contract changes.
7. Run or record current relevant checks.
8. **Stop** if the requested work requires architectural replacement.

### During implementation

- Make the smallest coherent additive change.
- Reuse existing patterns.
- Validate all new inputs.
- Preserve backwards compatibility.
- Handle null, missing, stale, malformed, and incomplete data.
- Keep private data out of public and recruiter views.
- Add targeted automated coverage.

### After implementation

1. Run typecheck.
2. Run lint.
3. Run relevant tests.
4. Run the full test suite when practical.
5. Run the production build.
6. Perform the required manual smoke test.
7. List every changed file.
8. List migrations.
9. Explain data-contract changes.
10. Explain remaining limitations.
11. Provide rollback instructions.
12. **Commit only when the phase passes.**

---

## Stop conditions

Stop and report instead of guessing when:

- The repository differs materially from the prompt assumptions
- Environment variables are unavailable
- Database access is unavailable
- A destructive migration appears necessary
- Authentication must be replaced
- Current tests fail before the change
- Engine contracts would need modification
- Production data could be lost
- The root cause is unproven
- A security requirement cannot be implemented safely

---

## Compatibility notes

| Existing guidance | Relationship |
|-------------------|--------------|
| `AGENTS.md` | Complementary — keep reading Next.js in-repo docs before coding |
| `docs/SAFETY_AND_TRUST_RULES.md` | Aligned — public-safe claims, minor data, no auto outreach |
| Contact-engine outreach/safety docs | Aligned — draft-only, public institutional contacts, no private minor scraping |
| `docs/BUILD_ORDER.md` | Historical MVP sequencing; some steps contemplate larger shell/campus replacements. For football-first beta work, **do not** treat those cleanup/replacement steps as authorization to break the non-refactoring contract. Prefer additive paths unless a later phase prompt explicitly authorizes a listed exception. |

---

## Application code

Recording these rules must not change application source. Later phases implement product work under this contract.
