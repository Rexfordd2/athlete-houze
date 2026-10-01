# Progressive Profile UX

**Status:** Phase 5 UX surfaces wired — soft intake extras + board progressive panel  
**Phase:** Football beta Phase 5 — Progressive profile enrichment  
**Authority:** [`PROGRESSIVE_PROFILE_RULES.md`](./PROGRESSIVE_PROFILE_RULES.md), [`SAFETY_AND_TRUST_RULES.md`](./SAFETY_AND_TRUST_RULES.md), existing Recruiting Board design system  
**Related:** [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md), [`FOOTBALL_BETA_EXECUTION_STATUS.md`](./FOOTBALL_BETA_EXECUTION_STATUS.md)

---

## 1. UX goal

Make profile depth feel like **timely help**, not homework.

- First visit: finish Recruiting Board intake in **about a minute**.
- Later: one clear improvement card at a time, always explaining why.
- Never imply scholarship outcomes, auto-messages, or fictional completeness.

---

## 2. Surfaces (additive; preserve current routes)

| Surface | Role | Notes |
|---------|------|-------|
| `/dashboard/recruiting-board` intake wizard | Initial concept set only | Keep 5-step structure; remap fields inside steps; do not add a progressive marathon |
| Board “Ready to act” / next-action bar | Highest-priority enrichment when it blocks the current action | Reuse `decide-recruiting-next-action` adjacency |
| Board package empty/partial states | Soft prompts for film / GPA when shortlist explains gaps | Unknowns stay visible; do not invent |
| Command Center / Athlete Graph summary | Optional progressive completeness strip | Opt-in; do not break existing graph bundle |
| Passport builder / share attempt | Harder gates for minors + unverified claims | Align with passport allowlist |
| Support-team review sheet | Family discussion, not data dump | Scrub private detail; invite guardian participation module |
| Dedicated “Improve profile” list (future) | Full queue of optional asks | Secondary; never replace the single primary card |

Do **not** introduce a new top-level product name that forks “Recruiting Board.” Progressive enrichment is a capability across existing athlete product surfaces.

---

## 3. Initial intake UX (60–90 seconds)

### 3.1 Tone

- Athletic, calm, plain language.
- Privacy reassurance stays visible (existing emerald privacy box pattern).
- Prefer chips and presets over typing (already used for levels, radius, urgency).

### 3.2 Suggested step composition (reuse wizard)

Keep `WIZARD_TOTAL_STEPS = 5`. Fold new required concepts into existing step jobs:

| Step | Title job | Concepts |
|------|-----------|----------|
| 0 / top of 1 | “Who is filling this out?” | `actor_role`: Athlete / Parent (or guardian) |
| 1 | Who are you as an athlete? | Football type, position, grad year, current level; show derived age band as quiet helper text when confident |
| 2 | Where do you want to play? | States/regions, country, target levels **including Unsure**, optional radius |
| 3 | Proof + academics (skippable depth) | Film status chips (required choice including “No film yet”), optional film URL, GPA band **or Skip**, optional profile URL |
| 4 | Goal + tempo | Primary goal chips + optional one-line; urgency; optional notes |
| 5 | Review and build | Existing review; show what was skipped without shame |

### 3.3 Copy for required initial concepts

| Concept | Label | Helper (one line) |
|---------|-------|-------------------|
| Actor role | I am the… | Parents/guardians can fill athlete facts. We still won’t ask for private phone numbers here. |
| Age band (derived) | Class band | Shown as “We treat this as underclass / upperclass based on grad year” — edit only if wrong |
| Football type | Football type | Tackle, flag, or both — unlocks the right pathway language |
| Position | Main position | Short code is fine (WR, OL…) |
| Grad year | Graduation year | Used for class and timeline |
| Current level | Current competition level | High school, JUCO, or college/post-college |
| Region | State or region | Where you want to be considered |
| Target level | Target level | Pick one or more — or **Unsure / still exploring** |
| GPA | GPA range | Optional. Skip if you don’t want to share yet. |
| Film status | Film status | Honest status helps the next action — “none yet” is OK |
| Primary goal | Primary goal this season | One focus for weekly next steps |

### 3.4 Film status chips (map to demo enum)

| Chip | Maps to |
|------|---------|
| No film yet | `no-film` |
| Raw clips only | `raw-clips` |
| Highlight-ready | `highlight-ready` |
| Full-game ready | `full-game-ready` |

Optional URL field appears when status ≠ no-film, still skippable.

### 3.5 GPA chips (map to Graph `gpa_band`)

| Chip | Value |
|------|-------|
| Below 2.5 | `below_2.5` |
| 2.5–2.9 | `2.5_2.9` |
| 3.0–3.4 | `3.0_3.4` |
| 3.5+ | `3.5_plus` |
| Skip for now | season soft-skip |

Avoid asking for exact GPA float in the fast path when band exists.

### 3.6 Primary goal chips (examples)

Use short chips; allow one custom line (PII-scrubbed like notes):

- Build a clear school shortlist
- Get film ready for coaches
- Explore realistic fit levels
- Involve my parent/guardian
- Prepare for outreach drafts this month
- Understand academics + eligibility basics

### 3.7 Unsure target level

Add preset chip **Unsure / still exploring** that satisfies “at least one target” without forcing FBS…NAIA selection. Copy:

> Unsure is valid. We’ll keep options broad and explain fit with more unknowns.

### 3.8 Timing microcopy

On step 1:

> About a minute. We’ll ask for deeper profile details only when they improve your next step.

On review:

> Skipped items stay available later — we won’t block your board.

---

## 4. Progressive request card pattern

Every progressive ask uses the **same card anatomy** (whether board strip, dashboard, or modal). Cards are interaction containers — one ask per card.

```
┌─────────────────────────────────────────────┐
│ [Module label]              [Optional · 1 min]
│ Headline (action-oriented)
│
│ Why we ask
│ What this improves   →  Match quality · …
│ Who can see this
│
│ [Primary CTA]   [Not now]   [Don’t ask again?]
└─────────────────────────────────────────────┘
```

### 4.1 Required microcopy slots

| Slot | UX rule |
|------|---------|
| Why | 1–2 sentences; specific to trigger (“You marked State U for a draft”) |
| Improves | Named completion groups as plain chips, not jargon codes |
| Who can see | Plain audience: “You + linked parent/guardian” / “Support team” / “Coach when linked” — never “public” unless share-safe |
| Time | Always show estimate |
| Required/optional | Badge: Optional / Needed for this action / Required to continue (rare) |
| Dismiss | “Not now” = soft dismiss; optional overflow for season skip / never for eligible optional fields |
| Re-prompt honesty | After dismiss: “We’ll check again in N days, or sooner if you pick a school.” |

### 4.2 Motion / presence

Keep light motion already common in product (progress bar, gold accent transitions). Prefer:

1. Card enter (short fade/slide)
2. Completion checkmark / group chip turn green
3. Soft progress on completion-group strip

Avoid sparkle stacks, emoji storms, or purple-glow trends that fight the existing HUD aesthetic.

---

## 5. Trigger → user-facing prompts

Templates align with [`PROGRESSIVE_PROFILE_RULES.md`](./PROGRESSIVE_PROFILE_RULES.md) §6. Fill bracket tokens from real session data only.

### 5.1 Missing film

| Slot | Copy |
|------|------|
| Headline | Add film status or a public film link |
| Why | Your board is ready to act, but coaches evaluate athletes with visible proof. “No film yet” is honest and still useful. |
| Improves | Contact readiness · Passport readiness |
| Who can see | You and your support team. Not public unless you later publish passport-safe proof. |
| Time | ~2 minutes |
| Required | Needed for outreach drafts that claim film |
| Dismiss | Not now → remind in 3 days |
| CTA | Update film |

### 5.2 School selected for outreach

| Slot | Copy |
|------|------|
| Headline | Finish proof for {School} before drafting |
| Why | You selected {School} for outreach drafting. Missing film or academics makes the draft weaker and less honest. |
| Improves | Contact readiness · Academic readiness |
| Who can see | Support team working set; school staff never contacted automatically |
| Time | ~2–4 minutes |
| Required | Needed for this school’s draft |
| Dismiss | Not now keeps the draft marked incomplete |
| CTA | Complete gaps |

### 5.3 Missing GPA for academic fit

| Slot | Copy |
|------|------|
| Headline | Add a GPA range or skip for this season |
| Why | Academic fit conversations work better with a range — or an explicit skip so we don’t guess. |
| Improves | Academic readiness · Contact readiness |
| Who can see | You and linked parent/guardian (not coaches by default) |
| Time | ~30 seconds |
| Required | Optional to browse; needed before some academic-selective outreach |
| Dismiss | Skip for this season allowed |
| CTA | Choose GPA range |

### 5.4 New position

| Slot | Copy |
|------|------|
| Headline | Update athletic fit for {Position} |
| Why | Your position changed. Size and craft notes from the old position may not apply. |
| Improves | Match quality |
| Who can see | Support team; coach-relevant notes if a coach is linked |
| Time | ~2 minutes |
| Required | Optional |
| Dismiss | Soft; we’ll ask again only if position changes |
| CTA | Refresh athletic fit |

### 5.5 Declining consistency

| Slot | Copy |
|------|------|
| Headline | What changed in your weekly rhythm? |
| Why | Your journey signals look less consistent than before. Naming a barrier helps the next action stay realistic. |
| Improves | Journey understanding · Support-team alignment |
| Who can see | You and linked parent/guardian |
| Time | ~1–2 minutes |
| Required | Optional |
| Dismiss | Remind in 14 days |
| CTA | Add journey context |
| Safety | Never diagnose injury; recovery language stays organizational |

Only show when real trend/evidence exists — never fabricate decline.

### 5.6 Suspected barrier

| Slot | Copy |
|------|------|
| Headline | Capture a practical barrier |
| Why | Something may be blocking progress (travel, cost, academics, schedule). Logging it prevents empty next steps. |
| Improves | Match quality · Journey understanding |
| Who can see | You and linked parent/guardian by default |
| Time | ~1–2 minutes |
| Required | Optional (high priority while open) |
| Dismiss | Soft while open; returns while barrier open |
| CTA | Add barrier |

### 5.7 Minor saving or sharing a profile

| Slot | Copy |
|------|------|
| Headline | Involve a parent/guardian before sharing |
| Why | Youth profiles need family visibility before share links or publish attempts. |
| Improves | Support-team alignment · Passport readiness |
| Who can see | You and linked parent/guardian |
| Time | ~2 minutes to start |
| Required | Required to continue sharing |
| Dismiss | Acknowledge and exit share — cannot silently skip for true minors |
| CTA | Continue with guardian path |
| Safety | No phone/email capture in this card; use approved invite flows when available |

### 5.8 Coach verification needed

| Slot | Copy |
|------|------|
| Headline | Request coach confirmation |
| Why | You’re about to treat athletic claims as share-ready. Coach confirmation keeps proof honest. |
| Improves | Passport readiness · Contact readiness |
| Who can see | Linked coach (coach-relevant). Not public until approved. |
| Time | Coach: ~2–5 minutes |
| Required | Needed before “coach verified” passport claims |
| Dismiss | Soft; remind in 14 days or on next share promotion |
| CTA | Request verification |
| Athlete limitation | Athlete cannot self-check “verified” |

---

## 6. Module UX summaries

### 6.1 Athletic fit

- Entry: chips for height/weight bands or number inputs matching Graph units; optional measurables.
- Empty state: “Size isn’t required for a first board — it sharpens fit later.”
- Completion: height+weight OR explicit “prefer not to say” season skip + position craft optional.

### 6.2 Academic fit

- Prefer band over float.
- Skip CTA equal visual weight to band chips (no dark-pattern trapping).
- Guardian-first wording when `actor_role = parent` or age band youth.

### 6.3 Geographic and practical fit

- Reuse radius presets (`50` / `100` / `200` / `500` / National).
- Barrier tags: Stay close to home, Limited travel budget, Academic hold, Schedule conflict — store as barriers/notes, not medical claims.

### 6.4 Recruiting proof

- Film status first, URL second.
- Link helper: “Public highlight page only — no private folders with personal info.”
- Align with next-action `proof_gap` wording when present.

### 6.5 Journey context

- Short ordinals and one note max per session.
- Tie to weekly next-action language; don’t open eight-domain essay UI here (Phase 7 Journey owns narrative exploration).

### 6.6 Guardian participation

- Printable support-team review remains the pilot path (Phase 8a).
- UX: “Discuss this sheet together” + mark “Family reviewed” when that engagement evidence exists.
- Invite UI remains behind future auth; design copy as if invite exists without implementing accounts now.

### 6.7 Coach verification

- Request queue for coach audience; athlete sees “Pending coach confirmation.”
- Coach UI (when available): confirm position, confirm film is athlete’s, confirm measurables — checklist, not free-essay.

---

## 7. Completion groups UX

### 7.1 Strip presentation

Show six compact status chips (not a fake overall magic score that promises outcomes):

| Chip label | Green meaning (athlete language) |
|------------|----------------------------------|
| Match quality | Enough basics to explain your shortlist |
| Contact readiness | Ready to draft honest outreach for selected schools |
| Passport readiness | Proof prepared for share-safe packaging |
| Academic readiness | Academics known or honestly skipped |
| Support team | Parent/coach involvement is clear |
| Journey | Goal and barriers are clear enough for weekly focus |

Use **Strong / Building / Gap** (already used in readiness helpers) rather than inventing new traffic-light brand language if the HUD already uses that vocabulary.

### 7.2 Tap behavior

Tapping a Gap chip opens the highest-priority request that feeds that group — still one card, full why/improves/who/time contract.

### 7.3 Investor / public caution

Completion strips are **private athlete UX**. Do not embed private group scores on public lead magnets or investor pages.

---

## 8. Parent vs athlete persona

| Moment | Athlete copy | Parent/guardian copy |
|--------|--------------|----------------------|
| Intake role | “I’m the athlete” | “I’m a parent/guardian helping” |
| Privacy | “Don’t add your phone here” | “Don’t add the athlete’s private phone here” |
| Academics | “Your GPA range” | “Your athlete’s GPA range” |
| Film | “Your film” | “Your athlete’s film” |
| Share gate | “Ask a parent to review” | “Review before any share link” |

Persona changes pronouns and ownership — not a different data model.

---

## 9. Empty, partial, error, stale states

| State | UX |
|-------|----|
| No enrichment rows | Hide progressive card; show completion strip from intake alone |
| Partial module | Show % or checklist only for that module when opened — not global fake 100% |
| Request expired | “This ask expired — refresh if still useful” → re-enqueue via trigger only |
| Stale film link | Treat as missing film; ask to refresh status |
| DB / feature flag off | Silent: board intake alone works |
| Visibility denied | Never show coach the academic card body; show “Family-only item” placeholder if needed |
| Malformed optional URL | Inline validation (existing intake URL rules) |

---

## 10. Accessibility & mobile

- Min tap height continuity with intake (`min-h-11` pattern).
- Card order: headline → why → improves → who → actions.
- Dismiss controls must be keyboard reachable; don’t rely on swipe-only.
- Completion strip wraps on narrow viewports; no horizontal page overflow (same board mobile rule).
- Live region when a required-for-action gate blocks share (“Sharing paused until a parent/guardian path is started”).

---

## 11. Copy bank — shared phrases

**Safe verbs:** organize, improve, clarify, prepare, draft, review, confirm, skip.

**Banned here:** guarantee, scholarship locked, NCAA approved, we’ll email coaches for you, verified recruit, injury diagnosis.

**Closing reassurance (optional footer on module pages):**

> Momentum, not magic. Deeper profile details improve readiness and fit clarity — they don’t promise outcomes.

---

## 12. Implementation sequencing (docs only; for later)

1. Wire explainable request card component fed by pure `decide-enrichment-requests` helper.
2. Remap intake fields for film status, GPA band/skip, primary goal, Unsure, actor role — without breaking build payload compatibility.
3. Enqueue from triggers on board events (proof gap, school select, share attempt).
4. Completion-group strip reading intake + observations.
5. Coach/guardian modules behind existing collaboration constraints.

No code in this pass.

---

## 13. QA checklist (manual, when UI lands)

- [ ] Intake still feels ≤90s for a prepared user
- [ ] Unsure target + Skip GPA + No film still builds a board
- [ ] Every progressive card shows why / improves / who / time / required / dismiss / re-prompt
- [ ] Minor share attempt blocks with guardian participation card
- [ ] Athlete cannot mark coach-verified
- [ ] Academic asks not visible to coach audience by default
- [ ] Dismiss soft-hides and returns on schedule
- [ ] No mailto/tel/SMS/auto-send introduced
- [ ] Privacy box still present on intake
- [ ] Mobile 390px: no document-level horizontal overflow
