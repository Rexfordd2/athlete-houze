# First-invite package (adults-only controlled pilot)

Documentation-only package for inviting **3–5 adult athletes** to the isolated preview.  
**Not** a production launch. **Not** a youth/guardian pilot. **Not** legal approval for minors.

**Participant support:** `help@athletehouze.com`  
Use for technical problems, incorrect recruiting contacts, access problems, privacy or security concerns, and pilot feedback.

| Document | Purpose |
|----------|---------|
| [ATHLETE_HOUZE_FOOTBALL_PRIVATE_PILOT.md](./ATHLETE_HOUZE_FOOTBALL_PRIVATE_PILOT.md) | Participant instructions |
| [INVITATION_COPY.md](./INVITATION_COPY.md) | SMS + email invitation |
| [OPERATOR_FIRST_INVITE_CHECKLIST.md](./OPERATOR_FIRST_INVITE_CHECKLIST.md) | Per-invite checklist |
| [INVITE_TRACKER_TEMPLATE.md](./INVITE_TRACKER_TEMPLATE.md) | Tracker columns (no PII in repo) |
| [INCIDENT_TEMPLATE.md](./INCIDENT_TEMPLATE.md) | Safe incident fields |
| [FEEDBACK_TEMPLATE.md](./FEEDBACK_TEMPLATE.md) | Participant feedback |
| [../FOOTBALL_BETA_CONTROLLED_PILOT_READINESS.md](../FOOTBALL_BETA_CONTROLLED_PILOT_READINESS.md) | Capacity, pause/rollback, verified evidence |
| [../ops/owner-led-athlete-pilot/README.md](../ops/owner-led-athlete-pilot/README.md) | Production three-athlete owner pack (Prompt 6). Athlete validation **NOT RUN**. |

## Hard rules

- No runtime, deploy, DNS, schema, or migration changes from this package  
- Do not commit real participant identities  
- Do not send invitations until adult eligibility is confirmed and health checks are 200  
