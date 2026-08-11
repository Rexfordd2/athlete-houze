# Private pilot incident template (safe fields only)

Use one record per issue. **Never** store passwords, tokens, full private board URLs, raw session IDs, Clerk subjects, complete intake, or full draft text.

| Field | Entry |
|-------|--------|
| timestamp (UTC) | |
| participant number | P# |
| affected page category | football / auth / claim / board / drafts / plan / other |
| safe error category | blank_page / temporary_unavailable / auth_failed / claim_failed / build_failed / wrong_contact / suspected_cross_user / other |
| HTTP status when known | or `unknown` |
| preview health | 200 / not_200 / unknown |
| Render health | 200 / not_200 / unknown |
| claim completed | yes / no / unknown |
| engine job created | yes / no / unknown |
| terminal state | building / completed / completed_empty / failed / unknown |
| private-data exposure suspected | yes / no |
| action taken | |
| resolution | |
| follow-up required | yes / no |

## Immediate rules

- Participant contact for follow-up: **help@athletehouze.com** (technical problems, incorrect contacts, access, privacy/security, feedback).  
- If **private-data exposure suspected = yes** → stop new invites; preserve evidence; do not delete data; notify via `help@athletehouze.com` ops.  
- Incorrect recruiting contact → mark category `wrong_contact`; tell participant to skip; never invent a replacement.  
- Technical blip → ask them to wait briefly and retry once before a new signup.
