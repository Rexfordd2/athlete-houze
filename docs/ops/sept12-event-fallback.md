# September 12 event demonstration fallback

**Label:** Event demonstration fallback — not a live GameSpeed or Ledger connection  
**Live origin:** https://athletehouze.com  
**Broad visual redesign:** **Deferred.** This fallback reuses existing public routes and copy primitives.

Use this script if guests arrive before the authenticated production journey is PASS. Do not switch them to `beta.athletehouze.com`.

Copy contract: `src/lib/event-launch/event-fallback.ts`.

---

## What is live today (verified 2026-09-10)

| Surface | HTTP | Notes |
| --- | --- | --- |
| https://athletehouze.com | 200 | Guided beta homepage. Opportunity Scan is the primary CTA. |
| `/opportunity-scan` | 200 | Free scan. No Stripe checkout URL. |
| `/experience` | 200 | Session Command Center. |
| `/football` | 200 | Public football game plan. |
| `/portfolio-preview` | 200 | Session portfolio preview. |
| `/proof-sprint` | 200 | `data-proof-sprint-checkout="manual"`. No Stripe URL. |
| `/sign-in` | 200 | Clerk. Ticket sign-in works; athlete dashboard context does not. |
| `/dashboard` | 307 → auth then Home | Home has no athlete badge on the synthetic account (Prompt 6 probe). |

Production Worker `athlete-houze` version `27801bcb-d111-48b8-9113-30a55f01a19e`, `releaseSha` `20ccc52e29421a14d5a1507e213f71a46f06e486`, `launchReady: true`. That is **not** a Connected GameSpeed or Ledger claim.

---

## Spoken opener

> You are looking at a labeled demonstration on athletehouze.com. It organizes recruiting information you already know. It does not promise a scholarship, a roster spot, or NIL income. GameSpeed and Athlete Ledger are not connected yet.

---

## 8-minute fallback flow

1. Homepage → **Start free 3–5 min scan** (`/opportunity-scan`).
2. Complete the scan with demonstration or guest-supplied public facts only.
3. Open `/experience` and point at labeled Demo / Information needed / Not connected items.
4. Optional: `/portfolio-preview` for how proof vs missing is shown.
5. Stop before “this is your live board.” Do not sign guests into another family’s account.

If a consenting athlete already has a working production account **and** the athlete badge is visible, leave this fallback and use the owner-led pilot script instead.

---

## What not to click

- GameSpeed Arena / campus buildings as if they ingest live rounds
- Ledger / NIL Roster “Connected”
- Proof Sprint as a paid checkout
- Beta or preview Worker URLs
- Operator tools (`ENABLE_OPERATOR_UI` stays off)

---

## After the event

Record only de-identified counts (how many guests used the scan, how many asked for accounts). Guest identities stay in the owner inbox. Athlete validation stays **NOT RUN** until the three-athlete pilot is actually observed.
