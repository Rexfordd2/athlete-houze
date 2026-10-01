# Stakeholder Check-In Rules

**Status:** Technical design only — **not applied**  
**Phase:** Football beta Phase 8 (collaboration) + Journey decision layer  
**Related:** [`SUPPORT_TEAM_PERMISSIONS.md`](./SUPPORT_TEAM_PERMISSIONS.md), [`STAKEHOLDER_INVITATION_DESIGN.md`](./STAKEHOLDER_INVITATION_DESIGN.md), [`JOURNEY_RECRUITING_DECISION_RULES.md`](./JOURNEY_RECRUITING_DECISION_RULES.md), [`STRATEGY_CREATIVITY_LAB.md`](./STRATEGY_CREATIVITY_LAB.md), [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md)  
**Authority:** [`FOOTBALL_BETA_DEVELOPMENT_RULES.md`](./FOOTBALL_BETA_DEVELOPMENT_RULES.md), [`SAFETY_AND_TRUST_RULES.md`](./SAFETY_AND_TRUST_RULES.md)

Defines **who checks in on what**, at which cadence, with which visibility — for eight-domain Journey + support-team collaboration. Does not replace authentication or Recruiting Board next-action ownership.

---

## 1. Current behavior

| Layer | Behavior |
|-------|----------|
| Journey decisions | Deterministic engine (`src/lib/athlete-journey/*`) emits `actionOwner`, `reviewAt` / review policy, `visibility` |
| Overview UI | `/dashboard/journey` — Floor / Gap / Edge story; support section; no multi-user check-in inbox yet |
| Owners | `athlete` \| `guardian` \| `coach` \| `trainer` \| `operator` \| `support_team` |
| Review policies | `rd3`, `rd7`, `rd14`, `rd28`, `on_barrier_open`, `before_share` ([`JOURNEY_RECRUITING_DECISION_RULES.md`](./JOURNEY_RECRUITING_DECISION_RULES.md) §11) |
| Support UX | Printable discussion sheet (8a) — family checklist; no scheduled stakeholder check-ins |
| Auth | Demo athlete context; check-ins must still respect visibility filters even before multi-user sessions |

---

## 2. What a “check-in” is

A check-in is a **time-bounded review obligation** tied to:

1. A Journey decision (`reviewAt` / policy), **or**  
2. An open domain barrier / Floor posture, **or**  
3. A progressive enrichment / coach-verify request, **or**  
4. A Lab experiment awaiting confirmation  

It is **not**:

- Automated email/SMS to coaches  
- A clinical appointment  
- Permission to widen visibility  
- Authority to send recruiting outreach  

Product language: “review,” “confirm,” “update status,” “family discuss” — never medical or outcome guarantees.

---

## 3. Role check-in charters

Map product roles → Journey `actionOwner` values.

| Product role | `actionOwner` | Check-in charter |
|--------------|---------------|------------------|
| **athlete** | `athlete` | Owns actions, proof updates, school work, outreach **drafts**, reflections, Lab start/complete |
| **parent_or_guardian** | `guardian` | Broad progress, deadlines, barriers (academic/logistics), family logistics, assigned support; **cannot** impersonate athlete outreach |
| **coach** | `coach` | Narrow verification requests (`coach_relevant`); confirm claims / movement / skill notes |
| **trainer_or_specialist** | `trainer` | Authorized physical / movement / recovery organization domains |
| **Athlete Houze operator** | `operator` / `support_team` | Manual review queues; escalations; audited interventions |

`support_team` as owner means “any active support link may help, athlete still accountable” — UI should still list concrete assignees when links exist.

---

## 4. Domain × default check-in owner

Align with Graph domain defaults and Journey R-rules.

| Domain | Default check-in owner | Guardian (youth) | Coach | Trainer | Visibility default for check-in notes |
|--------|------------------------|------------------|-------|---------|----------------------------------------|
| `physical_capacity` | athlete + trainer | informed | verify on request | primary specialist | `support_team` |
| `movement_quality` | coach / trainer | informed | primary verify | co-primary | `coach_relevant` |
| `game_processing` | coach | informed | primary | if granted | `coach_relevant` |
| `sport_skill_iq` | coach + athlete | informed | verify / Lab confirm | if granted | `coach_relevant` |
| `recovery_availability` | trainer | logistics assist only | no private recovery dump | primary | `support_team` (non-clinical) |
| `mindset_behavior` | athlete | co-owner youth | habits relevant only if coach_relevant | rare | `athlete_and_guardian` |
| `academic_life_stability` | athlete / **guardian if youth** | primary youth | **no** by default | **no** | `athlete_and_guardian` |
| `opportunity_identity` | athlete | progress + logistics | proof verify only | — | `support_team` → passport only via gate |

Hard exclusions during check-ins:

- Coach must **not** be shown family financial detail, unrelated recovery private notes, or academic barriers unless scopes explicitly granted (not default).  
- Trainer must **not** change recruiting shortlist, outreach drafts, or academic fields without authorization.  
- Parent must **not** author outreach as the athlete.

---

## 5. Cadence rules (reuse Journey review policies)

| Policy | When used for check-ins | Typical roles |
|--------|-------------------------|---------------|
| `before_share` | Every share / passport escalation | guardian (youth), athlete, operator review |
| `rd3` | Film / proof gap urgency | athlete; coach verify after link |
| `rd7` | Floor recovery, academic Floor, open barriers, no-reply review, family progress | trainer / guardian / athlete |
| `rd14` | Coach verification, passport candidates | coach / operator |
| `rd28` | Soft Edge Lab, habit adherence | athlete; trainer/coach as tagged |
| `on_barrier_open` | Each evaluation while barrier open | domain owner per §4 |

### Overdue behavior

1. Surface on Journey overview “Next review” and support section.  
2. Progressive may emit guardian/coach incomplete triggers — **product prompts only**.  
3. Do **not** auto-email stakeholders when overdue (unless invitation/email system is implemented, tested, and user opted into notifications — out of scope for default).  
4. Operator may pull overdue items into manual review queue with audit.

### Stale evidence

Journey stale rule remains: confidence caps + forced re-check when observations older than domain freshness windows. Check-in completion should write a new observation/evidence with `source` matching the acting role — never invent metrics.

---

## 6. Check-in action permissions

| Check-in action | Athlete | Guardian | Coach | Trainer | Operator |
|-----------------|---------|----------|-------|---------|----------|
| Mark family discussion done (engagement evidence) | yes | yes | no | no | yes (audited) |
| Confirm coach verification observation | request | acknowledge | **yes** | yes if athletic claim in trainer scope | yes |
| Update GPA band / transcript status | yes | yes (youth preferred) | no | no | audited assist |
| Recovery organization note | yes | logistics only | no private | **yes** | yes |
| Complete Lab reflection | yes | view summary youth | confirm result | confirm if in scope | review |
| Edit recruiting draft / school selection | **yes** | discuss / checklist only | no | no | review only |
| Promote `share_safe_passport` | request | consent youth paths | confirm athletic claim | confirm if scoped | **approve via review_events** |
| Revoke stakeholder access | yes | coach/trainer on youth | no | no | yes |

All writes respect `can_write_scopes` and domain authorization from [`SUPPORT_TEAM_PERMISSIONS.md`](./SUPPORT_TEAM_PERMISSIONS.md).

---

## 7. Visibility of check-in payloads

Check-in create/update must set `visibility` explicitly:

| Payload type | Visibility |
|--------------|------------|
| Family progress / academic barrier update | `athlete_and_guardian` |
| Coach verification note | `coach_relevant` |
| Trainer readiness note | `support_team` |
| Cross-role weekly summary for printable sheet | scrubbed `support_team` / `coach_relevant` titles only |
| Operator diagnostic | `operator_only` |
| Passport-facing claim | not a check-in write — use approval gate |

Printable support-team sheet stays read-only aggregation with private-detail scrub (phones/emails/parent DOB patterns) — check-ins must not undo that scrub.

---

## 8. Youth / guardian check-in requirements

When `isYouth` / minor progressive path:

1. Academic Floor check-ins prefer `actionOwner = guardian`.  
2. `before_share` check-ins require guardian path acknowledgment or active guardian link (see progressive `minor_saving_or_sharing_profile`).  
3. Coach/trainer check-ins may proceed on athletic domains, but family should see **deadlines and owners** without coach seeing family internals.  
4. Guardian completing a check-in does **not** equal athlete outreach authorization.  
5. Operator youth access: always `read_sensitive` / `operator_access` audit.

Adult athletes: guardian check-ins optional; athlete remains default academic owner.

---

## 9. Operator check-in & access logging

Operators participate when:

- Manual review / approval required  
- No trainer linked and Recovery Floor escalates  
- Invitation or link disputes  
- QA on demo athlete (must tag demo)

Logging rules (mandatory):

1. Opening a check-in queue item that reveals `athlete_private`, academic barriers, or full progressive dump → audit before return.  
2. Completing operator check-in → audit `update` / approval with reason code.  
3. No raw invite/passport tokens in audit JSON.  
4. Fail closed if audit cannot be written for sensitive operator read.

---

## 10. Relationship to weekly next-action

Recruiting Board `decideRecruitingNextAction` remains the **primary CTA** when Board-blocking. Stakeholder check-ins compose the Journey weekly story:

1. Floor line (owners + `reviewAt`)  
2. Gap line  
3. Edge / Lab line (optional)  
4. Primary CTA from Board **or** highest Journey decision  

Parents see the story at guardian allowlist; coaches see verification slice only.

---

## 11. Invitation readiness for check-ins

| Link status | Check-in participation |
|-------------|------------------------|
| `invited` | None (may see accept surface only) |
| `active` | Full charter within scopes |
| `paused` / `revoked` | None |

Overdue owner display: if role has no active link, surface “Unassigned — invite [role]” to athlete/guardian rather than silently assigning `support_team` email tasks.

---

## 12. Migration and rollback plan

### Migration

Check-in **rules** need no schema by themselves (derive from Journey `reviewAt` + stakeholder links). Optional later additive table only if product requires durable check-in instances:

| Proposed (optional later) | Purpose |
|---------------------------|---------|
| `athlete_stakeholder_checkins` | id, athlete_id, link_id, decision_key, due_at, completed_at, visibility, owner_role, status |

**Not required** to enforce permission model or invitation design. Prefer:

1. Ship permissions + invitations first (`0016+`).  
2. Keep check-ins derived from Journey decisions + Graph observations.  
3. Add durable check-in table only when inbox UX is authorized.

If durable table is added: follow Drizzle conventions, `ON DELETE no action`, visibility column required, audit on complete.

### Rollback

1. Flag-off stakeholder check-in UI.  
2. Journey engine and Board CTAs remain.  
3. Drop optional check-in table only if migration shipped.  
4. Do not revert Journey decision engine solely to undo check-in UX.  
5. Auth unchanged.

---

## 13. Explicit non-goals

- Calendar sync / SMS reminders as default  
- Clinical care plans  
- Coach access to full family Journey  
- Auto-closing barriers without evidence  
- Fictional “engagement score” from check-in counts  
- Replacing Autopilot or Board next-action systems  

---

## 14. Extension points (future code — not this pass)

| Concern | Extension |
|---------|-----------|
| Derive open check-ins | Pure helper over Journey decisions + active links + now() |
| UI | Additive Journey / parent panels; keep Board route contracts |
| Writes | Progressive observation / engagement evidence repositories with visibility filters |
| Tests | Owner ceilings, youth guardian academic, coach exclusion of academic barriers, overdue without email send claims |

---

## 15. Cross-references

- Permission ceilings → [`SUPPORT_TEAM_PERMISSIONS.md`](./SUPPORT_TEAM_PERMISSIONS.md)  
- Invite / delivery honesty → [`STAKEHOLDER_INVITATION_DESIGN.md`](./STAKEHOLDER_INVITATION_DESIGN.md)  
- Decision R-rules & review dates → [`JOURNEY_RECRUITING_DECISION_RULES.md`](./JOURNEY_RECRUITING_DECISION_RULES.md)  
- Lab verification → [`STRATEGY_CREATIVITY_LAB.md`](./STRATEGY_CREATIVITY_LAB.md)  
- Visibility matrix → [`ATHLETE_DATA_VISIBILITY_MATRIX.md`](./ATHLETE_DATA_VISIBILITY_MATRIX.md)
