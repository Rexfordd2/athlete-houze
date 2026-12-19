# Outside sports app integrations

Status: built on branch `feat/outside-sports-app-connections`. Not merged, not deployed, migration 0043 not applied anywhere.

Goal: let an athlete bring data from the sports apps they already use into Athlete Houze, so Athlete Graph and Intelligence see one picture of the athlete.

## What each app actually allows (checked December 2026)

| App | Real access | What Houze does now | What it takes to go further |
| --- | --- | --- | --- |
| Hudl | No public athlete API. StatsBomb and Wyscout are paid pro data products. School integrations go through Hudl sales. Coaches can export stats to a MaxPreps-format text file. | Profile link. CSV import of season stats. | A partnership conversation with Hudl. |
| MaxPreps | No API. CBS terms forbid scraping. Stats come from coaches and named partners only. | Profile link. CSV import of season stats. | A partnership with MaxPreps / CBS Sports. |
| Opendorse | No public API or developer portal. | Profile link. CSV import of deal list (amounts never stored). | A partnership conversation with Opendorse. |
| OVR (velocity based training) | No API. OVR Connect exports an athlete's full history to CSV in one tap. Coaches can export any athlete. | CSV import of every set: load, reps, mean and peak velocity, power, jump height. | Ask OVR for an API or a scheduled export. |
| NCAA Eligibility Center (NCAA ID) | No API. The lookup is a tool for compliance staff. | Athlete types their NCAA ID; shown as self-reported. | None available. |
| Polar | Open AccessLink API. Any Polar Flow user can create a client. | Connect with Polar sign-in. Pulls the last 30 days of training sessions. | Create the client (below). |
| WHOOP | OAuth API. 10-member sandbox, then manual review for 100, 1,000, 5,000 and unlimited members. Users report waits of weeks. | Connect with WHOOP sign-in. Pulls recovery score, resting heart rate and HRV. | Create the app, then apply for a higher tier. |
| Oura | OAuth app. Gen3 rings need an active membership. | Listed for planning only. | Register an app; adapter is a small addition. |
| Fitbit / Pixel Watch (Google Health API) | Replaced the Fitbit Web API, which shut down November 2, 2026. Scopes are Restricted and need a security review. | Listed for planning only. | Google's restricted-scope review. |
| Garmin | Program reopened October 2026. Starter tier is push-only with no history and needs a website and privacy policy. | Listed for planning only. | Apply to the Garmin Connect Developer Program. |
| Hawkin Dynamics, VALD, 1080 Motion | Org or user API keys for customers. | Listed for planning only. | A team or facility that owns the hardware shares a key. |
| Strava | Policy forbids showing data to anyone but the athlete, any AI use, caching over 7 days, and combining with other data. | Not planned. | Not compatible with Athlete Intelligence. |

## How data flows

```
CSV upload ─┐
            ├─> ExternalObservation ─> AthleteSignal (source "ext:<app>", athlete_private) ─> athlete_signals
Polar/WHOOP ┘
Profile link / NCAA ID ─> external_provider_connections (status "self_reported", never verified by Houze)
```

- `app_reports` and its signed server-to-server contract are unchanged. Outside apps never write there.
- Every signal is `athlete_private`, `confidence: null`, and marked `verifiedByHouze: false`.
- Re-importing the same file, or a longer export with old rows, never duplicates a signal (content-hash record ids plus the existing unique `identity_key`).
- Files are read once and not stored. Only a hash, size and row counts are kept in `external_import_batches`.
- Tokens are sealed with AES-256-GCM before they reach the database and are never returned by any route.
- Disconnecting deletes tokens and the link. Polar is also told to remove the user. Signals already imported stay with the athlete.

## Consent and minors

- Only an owner with consent rights (`requireApiAthleteWrite(athleteId, "consent")`) can import, link, connect, sync or disconnect.
- Wearable health and recovery data (Polar, WHOOP and the planned wearables) is adult-only for now. A high-school athlete's account gets a clear refusal. Guardian consent for health data needs its own consent scope and counsel review first.
- Stats, VBT files, profile links and NCAA ID work for high-school athletes too.
- NIL deal amounts are never stored.

## Code map

- `src/lib/integrations/external/catalog.ts`: every app, its real access model, and which Houze paths are built.
- `csv.ts`, `importers.ts`: CSV reading and the four import kinds (`vbt_sets`, `season_stats`, `nil_deals`, `metric_rows`).
- `profile-links.ts`: link and ID normalization (allowed hosts only, no fetching).
- `oauth.ts`: Polar and WHOOP OAuth, state, token sealing.
- `provider-sync.ts`: Polar exercises and WHOOP recoveries to observations.
- `to-signals.ts`: observations to `AthleteSignal`.
- `store.ts`: database side. `http.ts`: shared route errors.
- `src/db/schema/external-providers.ts`, migration `0043_external_provider_connections.sql`, rollback in `src/db/rollbacks/`.

## Screen

`/dashboard/connected-apps` shows a "Your other sports apps" section: one card per built app with its status, a link or ID field, a CSV upload with a summary of rows used and columns not used, and Connect, Sync now and Disconnect for Polar and WHOOP. Only an owner with consent rights sees the controls. If migration 0043 isn't applied, the section is left out and the rest of the page works as before.

## Routes

| Route | What it does |
| --- | --- |
| `GET /api/integrations/external` | Catalog. With `?athleteId=`, also that athlete's links (no tokens). |
| `POST /api/integrations/external/import` | Form upload: `athleteId`, `provider`, `kind`, `file` (CSV, 2 MB, 5,000 rows). |
| `POST /api/integrations/external/profile-link` | `{ athleteId, provider, value }` for Hudl, MaxPreps, Opendorse links or an NCAA ID. |
| `GET /api/integrations/external/{polar,whoop}/authorize?athleteId=` | Starts provider sign-in. |
| `GET /api/integrations/external/{polar,whoop}/callback` | Provider returns here. State must match the cookie, the signed-in user, unused and under 10 minutes. |
| `POST /api/integrations/external/{polar,whoop}/sync` | `{ athleteId }`. Pulls new data. |
| `POST /api/integrations/external/{provider}/disconnect` | `{ athleteId }`. Removes a link or connection. |

## Setup only the owner can do

1. Polar: create a client at https://admin.polaraccesslink.com with a Polar Flow account. Redirect URL: `https://<app origin>/api/integrations/external/polar/callback`.
2. WHOOP: create an app at https://developer.whoop.com (dashboard). Same redirect pattern with `whoop`. Scopes: `read:recovery`, `read:profile`, `offline`. Apply for a higher member tier before launch.
3. Set env vars on the Cloudflare Worker (see `.env.example`): `EXTERNAL_OAUTH_REDIRECT_BASE`, `EXTERNAL_TOKEN_ENCRYPTION_KEY`, `POLAR_CLIENT_ID`, `POLAR_CLIENT_SECRET`, `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET`. Each app's button stays off until all of its keys are set.
4. Apply migration 0043 (after review).
5. Later: Oura developer portal (https://developer.ouraring.com), Google Health API restricted-scope review, Garmin Connect Developer Program, and partnership conversations with Hudl, MaxPreps and Opendorse.

## Open risks

- Applying 0043: some existing databases carry wall-clock journal stamps (see `src/lib/ops/candidate-schema-upgrade.ts`), so a plain `drizzle-kit migrate` may skip 0043 there just as it skipped 0039–0042. Check the target database's newest stamp before applying. The SQL is additive and uses `IF NOT EXISTS`, so running it by hand is safe.

- WHOOP says a self-generated state should be eight characters; Houze uses 24 random characters stored server-side. Test against the sandbox before launch.
- Polar exercise listing returns the last 30 days only, and only after the user is registered to the client.
- OVR, Hudl and MaxPreps export columns can vary by version. Column matching is by alias, and unmatched columns are reported back to the athlete rather than guessed.
- The screen (`OutsideAppsPanel` on `/dashboard/connected-apps`) is checked by type check, lint and a production build, but has not been opened in a browser against a real database yet.
