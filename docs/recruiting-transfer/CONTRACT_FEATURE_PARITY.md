# Recruiting transfer contract and feature parity

Candidate commits:

| Role | SHA |
| --- | --- |
| Athlete Houze base | `51fccdbafc093bee091e7e0925825032946bb63a` |
| Source-state report | `b09bea839c93d5e686bf951e6990df640ac9b4fe` |
| Implementation | `c64d1652a12dbd8d240f3002e6d0088259a55c7f` |
| NIL Roster preservation checkout | `2534a012806c9190fd1c7b34a9bc8fd48731fb51` |
| NIL Roster receiver | `d9961edbd191d2a3f642cd4380b448b87e75c802` |

Route: `POST /api/integrations/athlete-houze/recruiting-events`

Schema: `1.0.0`

Event type: `recruiting.change.recorded`

Source app: `athlete_houze`

Source environments accepted by this candidate: `local`, `test`, `development`.

Authentication: HMAC SHA-256 over `` `${unixSeconds}.${rawBody}` ``, headers `X-AH-Timestamp` and `X-AH-Signature: sha256=<hex>`. This is the same construction as Athlete Houze app-report ingest.

Idempotency: one NIL inbox row per `eventId` / `idempotencyKey`. A retry returns the stored acknowledgement and does not insert again.

Revision rule: `athlete_houze_recruiting_current` advances only when `source_revision` is greater. The SQL guard is `athlete_houze_recruiting_current.source_revision < EXCLUDED.source_revision`.

Authorized summary fields: `changeKey`, `sourceRevision`, `kind`, `decision`, `programKey`, `programName`, `headline`, `nilRecordId`. Private keys (email, phone, parent, address, amount, secret, token) are rejected.

## Parity

| Behavior | Athlete Houze | NIL Roster ledger patch | This candidate's proof |
| --- | --- | --- | --- |
| Durable outbox | `recruiting_transfer_outbox` via migration 0039 | Not the sender | Writes survive the lost acknowledgement |
| Snapshot restore | `recruiting_transfer_snapshots` | Not applicable | Older snapshot restored, then replayed |
| HTTP route | Sender posts only to loopback plus the contract path | `api/integrations/athlete-houze/recruiting-events.ts` on the NIL Vite server. Disabled unless development mode names loopback `nil_roster_transfer_dev` | `http://127.0.0.1:<port>/api/integrations/athlete-houze/recruiting-events` served by `node node_modules/vite/bin/vite.js` in `/tmp/nil-roster-candidate` at `d9961edbd191d2a3f642cd4380b448b87e75c802` |
| Inbox | Not stored on Houze | `athlete_houze_recruiting_inbox` via `commit_athlete_houze_recruiting_event` | One row per event id |
| Current projection | Stores the acknowledgement summary | `athlete_houze_recruiting_current` via the same function. Guard: `athlete_houze_recruiting_current.source_revision < EXCLUDED.source_revision` | Newer revision 9 stayed in place during replay |
| Production reporting mode | Unchanged | `ATHLETE_HOUZE_REPORTING_MODE` unchanged | Sender refuses `APP_ENV=production` and non-local URLs |
| Production migration | 0038 runner unchanged | Supabase production not applied | 0039 script refuses non-local and any database other than `athlete_houze_transfer_dev` |
| Canary enrollment | Unchanged | Unchanged | Not used |
| Automated email or SMS | Not added | Not added | Not sent |

## Databases used for proof

| Role | Host | Database | Classification |
| --- | --- | --- | --- |
| Athlete Houze outbox | `127.0.0.1` | `athlete_houze_transfer_dev` | local |
| NIL Roster receiver | `127.0.0.1` | `nil_roster_transfer_dev` | local |
| Legacy share integration | `127.0.0.1` | `athlete_houze_schema_dev` | local |

No Neon production host was contacted. `drizzle.__drizzle_migrations` was absent on the transfer database (`to_regclass` returned null). Catalog checks and a rolled-back write were the migration proof.
