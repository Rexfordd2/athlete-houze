# Athlete Houze — authenticated acceptance and operating conclusion

**Window:** 2026-11-21, 4:29 PM–4:40 PM Pacific (2026-11-22, 00:29–00:40 UTC).
**Scope:** the authenticated journey after the same-day public-hub audit ([Athlete Houze PR #70](https://github.com/Rexfordd2/athlete-houze/pull/70)). No production merge, migration, DNS change, Clerk cutover, payment-setting change, or Deployment Protection change was made. No form was submitted and no account or database row was created.

The existing two-family harness is `e2e/p3-qa/proof-sprint-service.spec.ts`. It was not started. Unit tests are not a substitute for that run.

## A. Verified environment

| Surface | What was read | Result |
| --- | --- | --- |
| Production | `GET https://athletehouze.com/api/healthz` at 4:29 PM Pacific | HTTP 200. `appMode: production`. `releaseSha: fa62b98c1ca3661e2b5bace936cdbddc5b4ffee8`. `dbConfigured: true`, `dbReachable: true`. `authenticatedWorkflowReady: true`, `launchReady: true`, `launchBlockers: []`. `legalConfiguration.ready: true`. `warningsCount: 1`, `blockersCount: 0`. `demoReadonly: true`. |
| Production Clerk | HTML of `/sign-in`, `/sign-up`, `/recruiting-board`, `/proof-sprint` | One publishable key, prefix `pk_live_`. The key itself is omitted. |
| Preview Worker | `GET https://beta.athletehouze.com/api/healthz` and `GET https://athlete-houze-football-beta-preview.athlete-houze.workers.dev/api/healthz` | Both HTTP 200. `appMode: preview`. `releaseSha: 13e4a6569e53cae67586374dacc467384ed4d905`. `dbReachable: true`. `authenticatedWorkflowReady: false`. `launchBlockers: ["authenticated_workflow_not_ready"]`. `demoReadonly: true`. |
| Preview Clerk | HTML of `https://beta.athletehouze.com/sign-in` | One publishable key, prefix `pk_test_`. The server secret was not readable, so `sk_test_` versus `sk_live_` is not proven. |
| Production database fingerprint in source | `PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT` | `ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech`. This is the host the gates treat as production (`neondb`). |
| Neon project ids | Not re-read | No Neon token and no `DATABASE_URL` in this environment. `spring-king-25884763` (production) and `empty-mountain-92760238` (the isolated QA project named in `src/lib/ops/p3-qa-upgrade.ts`) were not confirmed or contradicted by an API call. |
| Cloudflare Worker version | Not re-read | No Cloudflare API token. The version id from PR #69 (`737c3246-0884-45f5-8bbf-227224db223f`) was not rechecked. The release SHA above is the live fingerprint. |
| `origin/main` | GitHub | Still `fa62b98c1ca3661e2b5bace936cdbddc5b4ffee8`. [PR #69](https://github.com/Rexfordd2/athlete-houze/pull/69) and [PR #70](https://github.com/Rexfordd2/athlete-houze/pull/70) are open and not merged. |

### Isolation

Isolation of a writable QA target was **not proven**. No test write was attempted.

What is known:

- Production and the preview Worker serve different SHAs. The preview health payload says `preview` and `demoReadonly: true`.
- The preview publishable Clerk key is a test key. Production's is live.
- Committed preview vars in `wrangler.preview.jsonc` set `APP_ENV=preview`, `ENABLE_DEMO_MUTATIONS=false`, `ENABLE_DEMO_RESET=false`, `ENABLE_OPERATOR_UI=false`, and `ENABLE_DEV_HEALTH=false`. Those are the file's vars, not a dump of the live Worker secrets. `DATABASE_URL`, `RESEND_API_KEY`, webhook tokens, and the Clerk secret were not readable, so storage, email, and inbound app reports were not proven to be pointed away from production.
- The public Proof Sprint page does not render a card field or a Stripe URL. `resolveProofSprintCheckoutHref` returns null even if `PROOF_SPRINT_CHECKOUT_URL` is set. The live CTA is `data-proof-sprint-checkout="manual"` and a `mailto:` reservation. That is the production page, not proof of the preview's outbound mail configuration.
- The acceptance harness refuses the only live preview. `p3QaBaseUrlFailure` rejects `beta.athletehouze.com`, `athlete-houze-football-beta-preview.athlete-houze.workers.dev`, and `athletehouze.com`. `p3QaDatabaseUrlFailure` accepts a hosted URL only when the endpoint is `ep-rapid-moon-b8fiiy1m` and the database is `athlete_houze_p3_qa` (project `empty-mountain-92760238`, branch `br-jolly-king-b85xxdhs`). Any other hosted database, including production `ep-rough-shadow-adoal8x9` / `neondb` and the archived preview `ep-spring-base-atxgcqmq`, is refused. This environment had no connection string, so that fingerprint was not taken.

`authenticatedWorkflowReady: true` on production is a flag. It is not evidence that a signed-in journey ran.

## B. End-to-end matrix

Statuses: **PASS** observed, **FAIL** observed and wrong, **BLOCKED** the safe target or credential was missing so the step was not run, **UNVERIFIED** the code path exists and was not exercised.

| # | Step | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Adult sign-up and sign-in | BLOCKED | `/sign-up` and `/sign-in` on production return HTTP 200 and render Clerk. The publishable key is `pk_live_`. Creating or signing in a user would write to the live Clerk instance. Not done. |
| 2 | Athlete profile and guardian consent | BLOCKED | No session. The Proof Sprint spec's guardian path (`PS_FAMILY_A_GUARDIAN_EMAIL`, relationship `parent_or_guardian`) was not run. |
| 3 | Opportunity Scan submission and durable session | BLOCKED | Same finding as PR #70. `POST /api/recruiting-board/build` creates a durable session. Not submitted on production. The archived preview is not an accepted write target. |
| 4 | Results returned to the submitting athlete | BLOCKED | Depends on step 3. |
| 5 | Athlete Graph loads saved identity and evidence | BLOCKED | Signed-out `/dashboard` returns 307 to `/sign-in?redirect=%2Fdashboard`. `GET /api/athlete-context` returns 401 with an empty body. The graph itself was not opened. |
| 6 | Recruiting Board intake and shortlist persistence | FAIL for the live currentness claim. BLOCKED for signed-in persistence. | `GET https://athletehouze.com/recruiting-board` is HTTP 200 and the HTML contains "Verified current". Every shipped `sourceCheckedAt` / `lastVerifiedAt` in the public catalog is `2026-08-09` (104 days before 2026-11-21). 163 of 180 catalog rows are stored as `verified_current` (6 pathway rows plus 157 college rows). The contact policy allows that status only within 30 days. See section D. Saving a shortlist requires a session and was not done. |
| 7 | Recruiting FitMap sourced explanations | UNVERIFIED | Not opened while signed in. Public preview ranking was not submitted, because submission persists a session. |
| 8 | Athlete Passport sharing scope | UNVERIFIED | Not opened while signed in. |
| 9 | Autopilot review without sending | UNVERIFIED | Not opened. The Proof Sprint runbook has no send control. That document was not executed against a case. |
| 10 | Parent or coach sees only permitted records | BLOCKED | Needs Family A plus a guardian and a coach in the isolated database. |
| 11 | Logout, new session, return visit | BLOCKED | No session was created, so preservation was not observed. |
| 12 | Family B cannot read, change, approve, or infer Family A | BLOCKED | `e2e/user-b-denial.spec.ts` and the Family B section of `e2e/p3-qa/proof-sprint-service.spec.ts` are the harnesses. Neither ran. No API call was made with a Family B cookie. |
| 13 | Consent withdrawal and revoked access | UNVERIFIED | The journey id `consent-revocation` exists in `src/lib/ops/p3-qa-fixtures.ts`. It was not run. |

Signed-out route behavior from PR #70 was rechecked only for `/dashboard` (307 to sign-in) and `/api/athlete-context` (401). The rest of that public matrix was not repeated.

## C. Security acceptance

| Control | Status | What was established |
| --- | --- | --- |
| Two-family isolation | BLOCKED | No synthetic families were created. The harness that would compare Family A and Family B never received a database fingerprint. |
| Guardian permission | BLOCKED | No guardian session. |
| Role controls | UNVERIFIED | Signed-out dashboard and athlete-context calls do not return a profile. Signed-in athlete, guardian, coach, and operator roles were not compared. |
| Consent | BLOCKED | No consent record was written or read. |
| Revocation | UNVERIFIED | Not exercised. |
| Production write refusal | PASS as a gate, not as a journey | `enforceAuthenticatedE2ePreviewSafety` refuses a missing `PREVIEW_DATABASE_ASSERTION`, a production-classified `DATABASE_URL`, and any Clerk key that is not `pk_test_` / `sk_test_`. `p3QaBaseUrlFailure` refuses the live apex and the archived preview hosts. Those gates were read. They were not executed against a loaded secret file, because no secret file exists here. |
| Payments | PASS for "the public page does not charge a card" | No card input and no `buy.stripe.com` URL on `/proof-sprint`. Checkout resolution returns null. An operator recording an in-person payment was not tested. |
| Outreach | UNVERIFIED | No message was drafted or sent. The public board copy says Athlete Houze does not email or text coaches. That sentence was not re-walked in a browser this run; it is the same page PR #70 recorded. |

## D. Repair register

### D1. Misleading "Verified current" on the public Recruiting Board

- **Broken boundary:** display. `public-college-opportunities.ts` maps `verified_recruiting_questionnaire` and `verified_staff_directory` to `verified_current` from readiness, not from age. `toPublicBoardOpportunityCard` and `buildPublicPreview` then printed that stored status and the stored label. The catalog dates were not wrong; the claim was.
- **Policy used:** `tools/football-contact-engine/docs/CONTACT_VERIFICATION_POLICY.md`. `verified_current` means seen within 30 days. `verified_recent` means within 90 days. Older official sources are `needs_recheck`. `stale` was not used, because stale means the source failed a re-check. These URLs were not re-checked into a new date.
- **Evidence the date is stale while the URL still answers:** on 2026-11-21, HTTP GET returned 200 for `https://ohiostatebuckeyes.com/sports/football/coaches/`, `https://rolltide.com/sports/football/roster/coaches`, `https://nflflag.com/`, and `https://www.popwarner.com/`. Their stored check date remains `2026-08-09`. A 200 does not make a staff page current.
- **Repair:** [PR #71](https://github.com/Rexfordd2/athlete-houze/pull/71), branch `cursor/public-board-verification-age-c989`, commit `784cec1db9afdcd56851b2a8ea26cba2dbe1457c`. Display and the verification filter age `verified_current` and `verified_recent` from the stored date. 0–30 days stays current, 31–90 becomes recent, and older, missing, or future dates become Recheck needed. Other statuses are not upgraded. `sourceCheckedAt` and `lastVerifiedAt` are not rewritten. Ranking scores are unchanged. The original date stays in the sentence.
- **Regression:** `npx vitest run` on `public-verification-age.test.ts`, `public-board-view.test.ts`, `public-beta-conversion.test.ts`, and `public-conversion-flow.test.ts` — 62 passed. `npx eslint` on the four files passed. `npx tsc --noEmit` passed. The full suite was not re-run.
- **Live retest:** not done. Production and `beta.athletehouze.com` still serve the previous build. PR #71 is not merged and was not deployed.
- **Residual:** `/demo/contact-tools` still renders the stored badge. That page is marked "Not live recruiting" and is not in product navigation. It was left unchanged.

### D2. Authenticated journey

No product defect was confirmed, because the journey could not be run. Absence of a failure is not a pass.

### Left untouched on purpose

| Item | State this run | Action |
| --- | --- | --- |
| [Athlete Houze PR #69](https://github.com/Rexfordd2/athlete-houze/pull/69) | Open, not merged | Promotion guard. Not deployed. |
| [NIL Roster PR #26](https://github.com/Rexfordd2/nil-biz-matcher/pull/26) | Open. Head `3b9b2a36bf1beef326ff5fb49f3db0d76c307a3c`. `NIL Roster CI` and `Vercel Preview Comments` succeeded. | Not merged. Live production and beta bundles on `athlete-ledger` and `athlete-ledger-beta` still contain `c44ef77`. |
| Vanta Supabase `puwjpnmlfwaxtrjtxxsj` | `puwjpnmlfwaxtrjtxxsj.supabase.co` does not resolve (name lookup failed). | Not resumed. `https://vanta-beta.vercel.app/api/health` returned 200 with `appVersion` `f5e2b4029c9c1fa4429239edc3fd42442601a602` at 4:37 PM Pacific. The app health check is not the Supabase project. |
| NIL Base | `https://nilbase.io/api/health` returned 503 `{"status":"degraded","db":"unreachable"}` at 4:37 PM Pacific. | Not restored. |
| GameSpeed | `https://gamespeed.vercel.app/` returned 200. | No release action. |
| Secrets of Athleticism | `https://secrets.athletehouze.com/` returned 200. | No release action. |
| Vercel Deployment Protection on NIL Roster previews | Not changed. | Still an owner action from PR #70. |

## E. Business readiness

The founder can explain the $149 Founding Athlete Proof Sprint and can take the money in person. The founder cannot yet rely on the software to assess, record, deliver, and bring that family back.

| Check | Status | What was seen | Manual fallback if the software path stays closed |
| --- | --- | --- | --- |
| Offer explanation | PASS | `/proof-sprint` contains `$149`, one-time, in person, `$65` per hour, and 72. It says the website never takes a card or sends a payment link. No card field and no Stripe URL. | Use the live page as the explanation. Do not add a payment link. |
| Lead intake | UNVERIFIED | The CTA is a `mailto:` reservation (`data-proof-sprint-checkout="manual"`). The message was not sent. | The founder receives that email and replies from the same thread. |
| Adult or guardian permission | BLOCKED | Not established in a session. | Confirm age 13 or older before taking payment. Ages 13–17: the parent or guardian initiates, pays, and attends. Record that confirmation in the founder's own notes until the case page is proven. |
| Permitted contact capture | UNVERIFIED | Not submitted. | Keep the contact in the email thread. Do not type a phone, address, or card number into an unproven form. |
| Payment without charging a card | PASS for the page. UNVERIFIED for the ledger. | Checkout href resolves to null. No operator receipt was recorded. | Collect $149 in person. Write the amount, date, method, and the founder's own reference in a receipt book. Do not write card numbers. The case page is the product ledger once an operator session is proven; it was not opened. |
| Session scheduling | UNVERIFIED | Not booked in the product. | Agree the time in the email thread and write it next to the receipt. |
| Assessment and evidence | UNVERIFIED | No graph measurement or board was saved. | The runbook already allows a manual evidence note when a saved graph or board does not exist. Use that note. Do not invent schools or claim a coach replied. |
| Athlete Graph and recruiting deliverables | UNVERIFIED | Not produced for a synthetic athlete. | The six deliverables in `docs/ops/founding-athlete-proof-sprint-runbook.md` can be prepared by hand: graph notes, a shortlist checked against public pages, a 14-day plan, a proof checklist, a parent summary, and the 20-minute review. |
| Parent summary and review | UNVERIFIED | Not opened. | Write the parent summary in plain language and hold the review in person. A coach does not acknowledge delivery. |
| 72-hour clock | UNVERIFIED | The clock starts only after intake, consent, full in-person payment, and operator acceptance. None of those timestamps were written. | Do not start a software clock. Track 72 hours from the moment the founder has the intake, the guardian consent, and the cash or in-person card receipt, using the receipt book. |
| Secure return | BLOCKED | Sign-in renders. A return session was not created. | Until a return login is proven, the family comes back through the same email thread and the in-person review, not through an assumed dashboard. |

No new software was added for this fallback. The runbook is the procedure.

## F. Final operating decision

Scores are confidence that the surface is ready to rely on today. They are not a grade of the code that was left unrun. Nothing below is a GO for an untested signed-in journey.

| Decision | Call | Confidence | Why |
| --- | --- | --- | --- |
| Public marketing hub | GO for navigation and the offer page. The Recruiting Board's "Verified current" badge is not part of that GO. | 0.88 | PR #70 walked the public hub the same day. This run re-read health (`fa62b98`, database reachable), `/opportunity-scan` (200), `/sign-in` and `/sign-up` (200), `/dashboard` (307 to sign-in), and `/proof-sprint` (price and no card field). Viewports were not repeated. |
| Authenticated Athlete Houze beta | NO-GO | 0.05 | The sign-in page renders with live Clerk. No account, consent, scan, graph, or return session was completed. The only live preview is refused by the acceptance harness, and its database host was not fingerprinted. |
| Recruiting and development tools | NO-GO | 0.22 | The public board renders real official URLs, and four of those URLs still answer HTTP 200. The currentness label on that board is false for every `2026-08-09` row. FitMap, the saved shortlist, Passport, and Autopilot were not used while signed in. PR #71 corrects the label and is not deployed. |
| Cross-app integration | NO-GO | 0.18 | Public entries still answer: Vanta health 200 on `f5e2b40`, GameSpeed 200, Secrets 200, NIL Roster bundles still `c44ef77`. NIL Base health is 503. The named Vanta Supabase host does not resolve. No evidence was delivered from one app into an Athlete Houze graph. |
| Manual-first $149 Proof Sprint | NOT A GO | 0.42 | The public contract is accurate and cannot charge a card. A careful founder can sell the conversation and collect $149 in person using the receipt book and the existing runbook. Assessment, the six deliverables, the 72-hour record, and a secure return login were not demonstrated in the product. |

### Founder actions required for the next boundary

These are the only actions this run needs from the founder. Do not paste secret values into chat. Put them in the gitignored files the harness already reads (`e2e/.env.clerk.testing.local` and the P3 QA env file).

1. Do not run the Opportunity Scan submit, sign-up, or case tools on `https://athletehouze.com` as the test. `authenticatedWorkflowReady: true` does not make production the QA database.
2. Provide a preview URL the harness will accept. `beta.athletehouze.com` and `athlete-houze-football-beta-preview.athlete-houze.workers.dev` are refused. The URL has to be a different https host, not the apex, serving the commit under test (`/api/healthz` `appMode` of `preview` and a matching `releaseSha`). If that host is a protected Vercel preview, the harness also requires `VERCEL_AUTOMATION_BYPASS_SECRET`.
3. Before any write, fingerprint the database and keep the result. The hosted database the harness accepts is Neon project `empty-mountain-92760238`, branch `br-jolly-king-b85xxdhs`, database `athlete_houze_p3_qa`, endpoint `ep-rapid-moon-b8fiiy1m`. The fingerprint must show that endpoint and database name, and must not show `ep-rough-shadow-adoal8x9` or `neondb`. Only then set `P3_QA_DATABASE_ASSERTION=confirmed_p3_qa_nonproduction`.
4. Use the development Clerk instance. `CLERK_SECRET_KEY` must start with `sk_test_` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` with `pk_test_`. The preview sign-in page already exposes a `pk_test_` key; the secret was not visible from here.
5. Provide synthetic users, not real families: `PS_FAMILY_A_GUARDIAN_EMAIL`, `PS_FAMILY_B_ATHLETE_EMAIL`, `PS_FAMILY_C_ATHLETE_EMAIL`, `PS_COACH_EMAIL`, and `PS_OPERATOR_EMAIL`. Those are the identities `e2e/p3-qa/proof-sprint-service.spec.ts` requires.
6. Review [PR #71](https://github.com/Rexfordd2/athlete-houze/pull/71) on its own. Do not treat this document as a deploy. Production still shows "Verified current" for the 2026-08-09 sources until that change is promoted through the normal release path. [PR #69](https://github.com/Rexfordd2/athlete-houze/pull/69) stays the promotion guard and is a separate review.
7. Leave NIL Roster PR #26, NIL Base's database, the Vanta Supabase project, and NIL Roster Deployment Protection as separate decisions. This run did not merge or resume any of them.
