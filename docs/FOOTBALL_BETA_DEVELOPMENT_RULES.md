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
- Current design system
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
- Rewriting working components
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
