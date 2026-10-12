# Athlete Houze External Task Handoff Contract

Athlete Houze is the ecosystem home. An athlete leaves it only for a task that is
genuinely completed somewhere else, and only after the surface they are standing
on has answered five questions.

| Question | Field |
| --- | --- |
| Why am I being sent there? | `reason` |
| What exactly am I going to do? | `taskLabel`, `taskType` |
| How will I know I am finished? | `completionDefinition` |
| Will the result sync back to Athlete Houze? | `connectionStatus`, `syncExplanation` |
| How do I return? | `returnBehavior`, `returnInstruction` |

All five are required fields on `EcosystemHandoff`. A handoff cannot be
constructed with four of the five answers: an unanswerable question means the
task is not ready to be offered, not that the athlete should guess.

## Where the code lives

| Concern | Module |
| --- | --- |
| The typed model | `src/lib/ecosystem-handoff/types.ts` |
| Per-provider rules | `src/lib/ecosystem-handoff/build-handoffs.ts` |
| Launch URL validation | `src/lib/ecosystem-handoff/launch-url.ts` |
| Per-athlete loading | `src/lib/ecosystem-handoff/load-handoffs.ts` |
| Events | `src/lib/ecosystem-handoff/analytics.ts` |
| The card | `src/components/ecosystem-handoff/EcosystemHandoffCard.tsx` |

## What this contract does not own

It is a presentation contract over registries that already exist. It does not
introduce a competing one.

- **Provider identity** comes from `INTEGRATION_REGISTRY`
  (`src/lib/integrations/registry.ts`). `HandoffProvider` is a subset of
  `IntegrationProvider`, enforced at compile time.
- **Connection truth** comes from `buildSourceConnectivity`
  (`src/lib/intelligence-spine/connectivity.ts`), computed per athlete from
  linked reports and pairing state. `buildEcosystemHandoffs` can only *project*
  that verdict into `connected` / `not_connected` / `human_guided` / `planned`.
  `human_guided` is the spine's Disabled or Human guided label. It has no code
  path that promotes a provider to Connected.
- **Per-athlete reads** are the same pair the Athlete Graph Sources tab performs,
  so a handoff card cannot disagree with that tab.

A provider having a live website is never evidence of anything. `planned` is a
statement about this repository: no ingest contract, no identity mapping, no
sender.

Hudl, SportsRecruits, Rivals, On3, NCSA, and FieldLevel are not
`HandoffProvider`s and they are not in `INTEGRATION_REGISTRY`. An
athlete-supplied film or profile link answers the same five questions on its
own card. That card's labels are External link only, Athlete-authorized
imported evidence, or Unavailable / planned. A public URL is never Connected
with a real approved data sync.

## The card

```
[Product]
Why this now      <- reason
Task              <- taskLabel (the heading)
Done when         <- completionDefinition (+ estimatedTime when known)
Connection:       <- Connected / Not connected / Human guided / Planned, plus the spine's reason
What comes back to Athlete Houze:
                  <- syncExplanation, plain language
How you get back  <- returnInstruction
[Open task]       <- or the manual fallback
```

The control is last. Every answer is above it, so nobody reaches the button
without having passed the explanation. This ordering is asserted against the
rendered markup, not just described here.

## Per-provider rules

### GameSpeed

The typical first task is **Run your GameSpeed baseline**. It is the only task
that can be described generically and truthfully, because "you have no
measurement yet, so nothing later has a starting point" is true of every athlete
with no linked result.

The card says results already arrive **only** when the spine reports Connected
*and* at least one linked report exists. Otherwise it says nothing comes back
automatically. A deployment with ingest disabled is **Human guided**, with the
manual path, and is never Connected.

The one development task, in order: no usable GameSpeed baseline; a stale or
conflicting baseline (do not advance); a fresh baseline with no valid Vanta
proof (one first-step acceleration assessment); unusable or stale Vanta
evidence (recapture); a reviewed finding (one retry); a fresh published proof
(no development task). A GameSpeed change is practice evidence. It is not a
claim that practice scores caused a game result. Academic or schedule
constraints may add a timing note only.

Once a fresh linked GameSpeed round exists, the baseline card is suppressed as
`already_done` and the next development task is the Vanta assessment, unless
that proof is already on file.

### Vanta

There is no generic "go look at Vanta" task. The assessment, recapture, or
retry is the one development task above. A caller-supplied activity is used
only for that assessment, after a fresh baseline and before a valid proof.
Connection status is athlete-specific, so ingest being wired in code while
credentials are absent does not read as Connected.

### NIL Roster

Pairing status decides the task.

| Pairing state | Task |
| --- | --- |
| A code is outstanding (`pending`) | Redeem it in NIL Roster (`account_pairing`) |
| Linked and delivering production updates | Update approved profile or opportunity information |
| Nothing linked, or canary-only | **No card.** Suppressed as `no_pairing` |

An unpaired account gets no card at all. Sending an athlete to edit a profile
Houze has no link to would produce work that quietly goes nowhere. Redeeming a
code is described as enabling a connection, not as delivering anything.

### Secrets to Athleticism

An external tool, treated as one until a formal integration exists. It can link
to a specific Today / question / lesson flow. It is deliberately **absent** from
`INTEGRATION_REGISTRY` — it has no ingest contract, identity mapping, or sender,
and adding it to make a type fit would be the dishonest fix. Its sync answer is
"No", always.

### NIL Base

NIL Base is school-, sponsor-, and compliance-side operations software. Its
generic home is **never** exposed to an athlete as an ecosystem app. A card
requires two independent things:

1. A described athlete-portal task. A URL does not describe a task.
2. A configured URL whose path is specific. A bare origin, `/`, `/home`, `/app`,
   `/dashboard`, or `/sign-in` is rejected as `path_not_specific`.

Even with both, a NIL Base errand is never eligible to become the emphasized next
step.

## Launch URLs

Nothing in this repository ships a product URL, and none is invented. A launch
URL exists only when an operator configured one *and* it survives parsing.

| Provider | Variable |
| --- | --- |
| GameSpeed | `NEXT_PUBLIC_GAMESPEED_BASELINE_URL` |
| NIL Roster | `NEXT_PUBLIC_NIL_ROSTER_TASK_URL` |
| Vanta | `NEXT_PUBLIC_VANTA_TASK_URL` |
| Secrets to Athleticism | `NEXT_PUBLIC_SECRETS_TO_ATHLETICISM_TASK_URL` |
| NIL Base | `NEXT_PUBLIC_NIL_BASE_ATHLETE_PORTAL_TASK_URL` |

Parsing follows `src/lib/highlights/source-url.ts`: https only, no embedded
credentials, no explicit port, no IP or `localhost` host, and never an Athlete
Houze origin — a handoff that points back at Houze is not a handoff. Vanta,
Secrets, and NIL Base additionally require a specific path.

There is no host allowlist. The real product hostnames are not known to this
repository, so an allowlist would either be invented or reject every legitimate
configuration.

**Unset is the supported default.** A rejected or absent URL degrades the card to
its `manualFallback` — instructions the athlete can actually act on — rather than
a dead button. That is why an unavailable integration still produces a usable
card.

## Return and completion

`returnBehavior` is `new_tab_houze_stays_open` whenever a link exists: the task
opens in a new tab with `rel="noopener noreferrer"`, so Athlete Houze is still
sitting in the original tab. That is the only option that answers "how do I
return" without depending on the external product. With no link the behavior is
`manual_return_no_link_available` and the card says plainly that the athlete is
not leaving.

**A return never completes anything.** `ecosystem_handoff_returned` records a
navigation fact and nothing more. `ecosystem_task_marked_complete` records that
the athlete said they finished — `completionEvidence` is
`athlete_self_report_only` or `none`, and `selfReportCompletesHouzeWork` returns
`false` unconditionally. Only a linked production report arriving through the
spine changes what the next-step decision sees.

## Placement in the next step

`decideNextStep` remains the single recommender. `NextStep` gained an optional
`handoff`, and `NEXT_STEP_TIERS` gained `external_task` below every
Houze-internal tier. Home, Autopilot, and Intelligence all read the same
`loadNextStep`, so they cannot disagree about an outbound task.

An outbound task becomes the emphasized step only when:

- nothing inside Athlete Houze is waiting on the athlete — no load failure, no
  blocking recruiting work, no purchased obligation, no due saved action; **and**
- the recruiting decision is `continue_outreach_wave`, its steady state; **and**
- the handoff is a `baseline_measurement`, `assessment_activity`,
  `correction_retry`, or `recapture_review`.

The recruiting allowlist is deliberate rather than a `blocking === false` check.
Most non-blocking recruiting actions — a proof gap, an unpersonalized draft, a
due follow-up — are still recruiting work, and an external product must not step
in front of them.

A first-time athlete with an incomplete profile therefore sees an internal step
and **no** outbound card. That is correct, not a gap.

## Events

Four events, through the existing first-party analytics abstraction: a bounded
`sessionStorage` buffer plus a `CustomEvent` on `window`, mirroring
`src/lib/founding-athlete/analytics.ts`. No vendor, no network request.

- `ecosystem_handoff_viewed`
- `ecosystem_handoff_opened`
- `ecosystem_handoff_returned`
- `ecosystem_task_marked_complete`

Every field is drawn from a closed enum — provider, task type, connection status,
launchability, completion evidence. There is no free-text payload, so an athlete
name, school, opportunity, URL, or score cannot leak into an event. Payloads are
rebuilt field by field rather than spread, so a caller cannot widen them.
`completionEvidence` rides on every event, which is what stops a
`marked_complete` row from later being read as a delivered result.

## Verification

| Check | Command |
| --- | --- |
| Contract rules | `npx vitest run src/lib/ecosystem-handoff` |
| Customer acceptance | `src/lib/ecosystem-handoff/first-time-athlete-acceptance.test.ts` |
| Browser layout at 390 / 768 / 1440 | `npm run test:e2e:retained` |

The acceptance test drives the real shared decision and renders the real card
through `renderToStaticMarkup`, so each claim is checked against what an athlete
would be shown. Viewport behaviour is covered twice: as a static layout contract
in vitest (no fixed widths, wrapping control rows, breakable long values, 44px
controls) and as a real measurement in
`e2e/retained-tools/ecosystem-handoff.spec.ts`, which reuses
`e2e/helpers/measure-layout.ts`. The e2e spec needs Clerk credentials and a
reachable deployment; without them it reports honestly through
`gateAuthenticatedAcceptance` rather than reporting a pass.

## Technical debt

Reuse already-loaded Intelligence connectivity when resolving ecosystem handoffs.

`assembleAthleteIntelligence` already loads `listReportsForAthlete` and
`loadNilRosterConnectionView`. `loadEcosystemHandoffPlan` reads that same pair
again. Sharing the already-loaded connectivity inside one request would remove
the duplicate read. This is an optimization, not a current correctness defect:
the handoff loader still fails closed, keeps the same connectivity semantics,
isolates athletes by id, and does not cache private athlete data across requests.
