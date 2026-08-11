# Security note — athlete intake data in deployment artifact and git history

**Status:** Contained in code — **NOT remediated** (sanitized artifact not yet deployed)
**Discovered:** 2026-08-06, during production release audit
**Discovered by:** Release engineering pass (Cursor agent)
**Severity:** Medium — confirmed unauthorized-availability risk, no confirmed unauthorized access

This note is deliberately redacted. It records categories and counts only. Do not add
athlete names, profile or film URLs, CSV rows, or other identifying values to this file,
to tests, to commit messages, or to screenshots.

---

## 1. What happened

Two related exposure paths were found for the same operator-only dataset,
`tools/football-contact-engine/data/athletes/`.

**Path A — deployment artifact.** The Cloudflare Worker package
(`.open-next/server-functions/default/`) contained the entire
`tools/football-contact-engine` workspace, roughly 1,700 files. Next.js
`outputFileTracingExcludes` in `next.config.ts` was configured to exclude that tree but
does not reliably do so. The preview build/deploy pipeline compensated with a scrub step;
the production pipeline (`build:sites`, `deploy:sites`) called OpenNext directly and had
no equivalent guard. Any production deploy run from a working copy containing that
directory therefore packaged the data.

**Path B — git tracking.** `.gitignore` excluded only
`tools/football-contact-engine/data/athletes/job_*.csv`. The web-submitted intake files
(`web_*.csv`) were **not** ignored and were tracked and pushed to the remote.

## 2. Affected artifacts

| Artifact | Detail |
|----------|--------|
| Cloudflare Worker | `athlete-houze`, production versions built with `deploy:sites` before commit `6246298` |
| Git remote | `Rexfordd2/athlete-houze` — **private** repository, all branches containing the tracked files |
| Files | 5 web-submitted intake rows + 1 non-template working file; 6 synthetic `template_*.csv` unaffected |

## 3. Categories of information involved

Per-row, from a public recruiting intake form:

- sport position and graduation year (at least one row indicates a minor)
- self-reported academic GPA
- geographic region and search radius
- competition-level preferences and free-text recruiting notes
- links to public third-party athlete profile and film pages

The linked third-party pages are publicly accessible and identify the athlete by name.
No passwords, tokens, payment data, government identifiers, medical records, or contact
details (email/phone/address) were present in these files.

## 4. Evidence of exposure boundaries

- **HTTP spot checks returned 404.** Requests to the apex domain for three representative
  packaged paths (engine entry script, an intake CSV, a template CSV) all returned
  `404`. Files inside `server-functions/` are part of the Worker code bundle and are not
  served by the static asset handler.
- **Git remote is private.** `gh repo view` reports `"visibility":"PRIVATE"`,
  `"isPrivate":true`. Exposure is limited to accounts with repository access.
- No evidence of unauthorized access was sought or found; this repository has no access
  logging available to this review.

## 5. Why artifact inclusion still matters

A 404 proves the data was not *routable*, not that it was not *present*. The data was
still:

- distributed to Cloudflare's edge inside every affected Worker version;
- retained in prior Worker versions, which remain retrievable through Cloudflare's
  version history independently of the current deployment;
- outside the scope of the retention and deletion controls described in
  `docs/DATA_RETENTION_AND_DELETION.md`, since it lived in a build artifact rather than
  the database;
- one routing, framework, or handler change away from becoming reachable.

The same reasoning applies to git: a private repository limits the audience but does not
make committed athlete data appropriate to retain.

## 6. Containment implemented in code

| Control | Where | Commit |
|---------|-------|--------|
| Production build/deploy scrub + refuse for `tools/` | `scripts/build-sites.ts`, `scripts/deploy-sites.ts` | `6246298` |
| Generalized artifact guard (intake dirs/CSVs, engine outputs, registry snapshots, local env files, session store) | `src/lib/deployment/artifact-guard.ts` | this change |
| Standalone auditable check | `npm run verify:artifact` | this change |
| Safe clean for reproducible verification | `npm run clean:sites` | this change |
| Synthetic-sentinel regression tests | `src/lib/deployment/artifact-guard.test.ts` | this change |
| Intake files ignored; only `template_*.csv` tracked | `.gitignore` | this change |
| Intake files untracked (`git rm --cached`, working copies kept) | — | this change |

The guard **fails closed**: any forbidden path that survives the scrub terminates the
build or deploy with a non-zero exit code.

### Verification from a clean build

```
npm run clean:sites      -> Removed .open-next
npm run build:sites      -> ! Removed 1 forbidden path(s): server-functions/default/tools
                            Production package clean (1724 files scanned, 0 advisory)
npm run verify:artifact  -> Scanned 1724 files; No forbidden content (exit 0)
```

The build re-created the leak and the guard removed it, which confirms both that
`outputFileTracingExcludes` is ineffective here and that the guard is load-bearing.

The rule matches the whole `tools/` tree rather than the engine subdirectory. Scrubbing
only the engine left an empty `tools/` shell that still failed the existing preview
packaging check. Vendored tools directories inside `node_modules` are exempt.

Zero advisory findings means the package contains no source maps.

## 7. Still required to remediate

Containment stops *new* unsafe artifacts. It does not remove existing ones.

1. **Deploy a sanitized build.** Until then the active Worker version still contains the
   data. This is the single most important remaining step.
2. **Retire affected Cloudflare Worker versions** so the data is not retrievable from
   version history.
3. **Decide on git history.** The files are removed from the working tree going forward
   but remain in history. Purging them requires a history rewrite and force-push, which
   is prohibited without explicit founder authorization and coordination with every
   clone holder.
4. **Assess notification duty.** At least one row appears to belong to a minor. Whether
   notice is owed depends on jurisdiction and the privacy policy in force at collection
   time. Route through `docs/LEGAL_REVIEW_QUEUE.md`.

## 8. Prevention controls and follow-up

- Keep `npm run verify:artifact` in any future CI pipeline. **The repository currently has
  no CI configuration (`.github/` is absent)**, so the check runs through the build/deploy
  scripts and the test suite only.
- Store future athlete intake in the database under existing retention controls rather
  than in a gitignored local directory.
- Re-run `npm run verify:artifact` before every production deploy.
- Treat `outputFileTracingExcludes` as advisory, never as a security control.

## 9. Timeline

| When | What |
|------|------|
| 2026-08-06 | Leak detected by an existing failing test (`preview-environment.test.ts` tools-packaging check) |
| 2026-08-06 | Production pipeline gap confirmed; scrub + refusal added (`6246298`) |
| 2026-08-06 | Git tracking gap found; guard generalized, intake untracked, this note written |
| pending | Sanitized artifact deployed and verified |
| pending | Affected Worker versions retired |
| pending | Founder decision on git history and notification duty |
