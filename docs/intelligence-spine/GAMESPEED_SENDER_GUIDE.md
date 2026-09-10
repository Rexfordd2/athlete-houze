# GameSpeed → Athlete Houze sender guide

## Status

- Athlete Houze receiver: `POST /api/app-reports` with `sourceApp=gamespeed` and `eventType=gamespeed.round.completed`
- Pairing: Houze `POST /api/integrations/gamespeed/connect-intent` (Clerk owner) then GameSpeed server `POST /api/integrations/gamespeed/complete-link` (source-scoped HMAC)
- Connected is shown only after a consented mapping **and** a saved round stored on the correct Houze athlete
- GameSpeed stays **Disabled** until `APP_REPORT_TOKEN_GAMESPEED` or `APP_REPORT_HMAC_SECRET_GAMESPEED` is set on Houze

## Source-scoped credentials

GameSpeed must not use the shared Vanta/NIL `APP_REPORT_TOKEN`.

Houze:

```env
APP_REPORT_TOKEN_GAMESPEED=
APP_REPORT_HMAC_SECRET_GAMESPEED=
```

GameSpeed (Supabase Edge Function secrets — never `VITE_*`):

```env
ATHLETE_HOUZE_REPORT_URL=https://athletehouze.com/api/app-reports
ATHLETE_HOUZE_REPORT_TOKEN=
ATHLETE_HOUZE_REPORT_HMAC_SECRET=
ATHLETE_HOUZE_COMPLETE_LINK_URL=https://athletehouze.com/api/integrations/gamespeed/complete-link
ATHLETE_HOUZE_SERVER_DISCONNECT_URL=https://athletehouze.com/api/integrations/gamespeed/server-disconnect
```

Send `X-AH-Source: gamespeed` on every call.

## Live path status

GameSpeed remains **Disabled / not CONNECTED** on production until all of the following exist:

1. Houze Worker secrets `APP_REPORT_TOKEN_GAMESPEED` and `APP_REPORT_HMAC_SECRET_GAMESPEED` (shared Vanta/NIL token is not enough)
2. Additive migration `0033_gamespeed_source_connections` applied on the target Houze database (founder-gated; not applied by this change)
3. GameSpeed `supabase/houze_integration.sql` applied
4. Edge Functions `houze-connect`, `houze-report-round`, `houze-disconnect`, `houze-reconcile` deployed with `ATHLETE_HOUZE_*` function secrets (never `VITE_*`)
5. A real synthetic GameSpeed user and Houze athlete complete pairing, then a saved `user_rounds` row is delivered and stored on that athlete

`beta.athletehouze.com` stays frozen. Do not mark Intelligence GameSpeed **Connected** from fixtures, pairing codes, or unresolved 202s.

## When to send

Report **only after** `user_rounds` insert succeeded for the signed-in GameSpeed user. The Edge Function re-reads that row and ignores client-claimed metrics and Houze athlete IDs.

## Honest labels

This is an app-recorded practice round, not independently verified football performance. Evidence is private until the athlete approves a round for Passport.

## Disconnect and backfill

Disconnect from Houze Intelligence or GameSpeed account panel. Existing private evidence stays stored; new rounds are not attached.

GameSpeed enqueues delivery only while the GameSpeed user is `connected`. Historical rounds are enqueued only when the user checks consented backfill while redeeming the pairing code.

Backfill is not implied by later round sync.
