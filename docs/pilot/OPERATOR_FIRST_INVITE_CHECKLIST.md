# Operator checklist — first invite (adults-only)

**Pilot:** Athlete Houze Football Private Pilot (preview)  
**Cohort:** Adults only · 3–5 invites · 1–2 active builders · ≤4 builds/hour · 1–2 invites/day week one  
**Preview URL:** `https://athlete-houze-football-beta-preview.athlete-houze.workers.dev/football`  
**Do not invite minors. Do not deploy production. Do not change DNS/schema/migrations.**

Copy one row of this checklist per invitee. Use **participant numbers** (P1, P2…) — never paste emails or private intake into shared logs.

---

## Before invitation

- [ ] Participant confirmed **adult (18+)** and able to complete the adult legal flow personally  
- [ ] Participant added to the **private invite list** (local operator sheet — not this repo)  
- [ ] Youth/guardian path **not** suggested or advertised for this cohort  
- [ ] Preview health `GET …/api/healthz` → **200**  
- [ ] Render health `GET …/healthz` → **200**  
- [ ] No active incident open  
- [ ] Build capacity available (fewer than 2 active builders; under hourly limit)  
- [ ] Support email monitored: `help@athletehouze.com` (technical, wrong contacts, access, privacy/security, feedback)  

- [ ] Participant instructions link/attachment ready (`docs/pilot/ATHLETE_HOUZE_FOOTBALL_PRIVATE_PILOT.md`)

## During onboarding

- [ ] Participant reaches anonymous intake on `/football`  
- [ ] Authentication succeeds  
- [ ] Legal acknowledgments complete (Privacy + Terms versions shown)  
- [ ] Age attestation is adult-eligible (`13+` / adult path — **not** under-13)  
- [ ] Claim / Save Board succeeds once  
- [ ] Board enters building  
- [ ] Board reaches a terminal state (`completed`, honest `completed_empty`, or failed with safe retry)  
- [ ] No duplicate submission / second claim loop observed

## After completion

- [ ] Best targets visible **or** honest completed-empty state shown  
- [ ] Drafts available when board completed with targets  
- [ ] Weekly plan available when board completed  
- [ ] Participant reminded to **verify every contact** before outreach  
- [ ] Reminded: drafts are copy-only; no auto-send; no recruiting guarantees  
- [ ] Issue status recorded on invite tracker (category only)  
- [ ] **No** private data copied into the incident log (no full URLs, session IDs, drafts, intake)

## If something goes wrong

- [ ] Use `docs/pilot/INCIDENT_TEMPLATE.md`  
- [ ] Pause further invites if privacy exposure is suspected  
- [ ] Do not restart production resources; do not wipe preview data
