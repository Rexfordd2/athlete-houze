# Football beta cleanup — screenshot inventory

Anonymous captures from 2026-09-07 against a locally built production
server at `http://127.0.0.1:3100`, at application SHA
`753bed2c5a106c6ec48244511dcd178f0ee0797f`. Acceptance-tightening SHA
`b7e6eaa72e388602cd30e55ce999f9fd0944527b` did not change those public
surfaces. The live preview Worker is reachable but does not serve that
SHA, so it was not used for new captures. Authenticated populated
captures remain blocked at `59413b3` — preview credentials and Wrangler
auth are still absent, so no new populated shots exist. This inventory is documentation.

Eight representative images are committed under
`docs/evidence/cleanup-screenshots/` so repository collaborators can open
them on GitHub without a Cursor session. The repository is private, so
unauthenticated raw.githubusercontent.com returns 404. Workspace-only
`cursor.com/agents/.../artifacts` query links return HTML, not the PNG.
The full 39-image ZIP remains in the agent artifact store for this run:

- `/opt/cursor/artifacts/football-beta-cleanup-screenshots-753bed2.zip` (39
  anonymous PNGs + `MANIFEST.md` + `README.txt`)
- `/opt/cursor/artifacts/cleanup_screenshot_contact_sheet.png`

Reproduce with:

```
npm run build
npx next start --port 3100
npx tsx scripts/capture-cleanup-screenshots.ts
```

Files land in `artifacts/screenshots/cleanup/` (gitignored). Override with
`SHOT_OUT_DIR`. This run used
`artifacts/screenshots/cleanup-753bed2/`.

## What these images are, and are not

**Inspected anonymous screenshots.** Public marketing, investor, pre-claim
board, Highlight Library states, and the mobile drawer. Synthetic public
catalog only.

**Measured layout.** Separate from screenshots:
`npm run measure:layout` reported no overflow, clip, or undersized target on
the public and Highlight Library routes.

**Not playback proof.** `highlight-library-player-loaded-*.png` shows the X
embed widget after the viewer pressed Load. That is widget readiness for one
clip. It does not prove that video played, and it does not prove that all 20
clips play. Source URL and metadata verification is `npm run highlights:verify`
(20/20 pages and embed endpoints responded). A blocked-provider fallback
(`highlight-library-player-fallback-*.png`) proves the honest refusal path,
not success.

**Not authenticated populated tools.** Home, Board, FitMap, Graph,
Intelligence, Passport, Autopilot, Parent/Coach Board (athlete, parent, and
coach), the owned Best 25 document, and the drawer over populated Home were
not photographed. Clerk keys and the three test identities are absent here.
The capture script recorded those destinations as missing rather than
photographing `/sign-in` and calling it a tool.

## Anonymous pass — 39 images

| File | What it shows | Widths |
| --- | --- | --- |
| `marketing-home-*.png` | Opening marketing page | 1440, 768, 390, 320 |
| `football-lead-magnet-*.png` | Public football lead magnet | 1440, 768, 390, 320 |
| `investors-*.png` | Investor page | 1440, 768, 390, 320 |
| `recruiting-board-preclaim-*.png` | Recruiting Board pre-claim intake | 1440, 768, 390, 320 |
| `highlight-library-*.png` | Highlight Library, all 20 clips, player idle | 1440, 768, 390, 320 |
| `highlight-library-filtered-*.png` | Filtered to X | 1440, 768, 390, 320 |
| `highlight-library-empty-*.png` | Over-narrow filter, “Show all clips” | 1440, 768, 390, 320 |
| `highlight-library-player-loaded-*.png` | Viewer asked for the player; X widget appeared | 1440, 768, 390, 320 |
| `highlight-library-player-fallback-*.png` | Provider refused; “Open on X” still offered | 1440, 768, 390, 320 |
| `tool-drawer-open-*.png` | Mobile drawer over the library | 768, 390, 320 |

## Inspected, not just counted

**Desktop library (`highlight-library-1440.png`).** Filters lead. Hashtag
control is present because the catalog has observed tags. No paragraph about
missing project credentials. Browse list on the left, player on the right.
Selected reel is Parrish Myers III. Player is idle: “Load X player” and
“Open on X”. Attribution is “Posted by Parrish Myers III (@Parrish22_717)
on X.” once. Feature label is “Featured film”. Counter reads “20 clips.”

**Phone library (`highlight-library-390.png`).** Player is above the catalog,
so a tap does not have to scroll past 20 rows to watch. Same idle player and
source link.

**Widget after Load (`highlight-library-player-loaded-1440.png`).** The X
embed widget rendered for Parrish Myers III. That is one clip’s widget
readiness. The still image does not show a playing video and is not a count
of 20 successful plays.

**Provider refusal (`highlight-library-player-fallback-1440.png`).** The
player hosts were blocked. Status is “The X player did not load…”, with
“Try loading again” and “Open on X” still on the page. It does not say
“Playing”.

**Empty filter (`highlight-library-empty-1440.png`).** Search
`zzzz-no-such-athlete` yields “NO CLIPS MATCH THESE FILTERS”, “0 of 20 clips
match.”, “Clear filters”, and “Show all clips”.

**Drawer at 320 (`tool-drawer-open-320.png`).** The panel is the full
viewport. Close control is inside the dialog. The nine tools plus Settings
are listed; Highlight Library is the current page. This is the unauthenticated
library menu, not a role-projected Best 25 menu.

**Pre-claim board (`recruiting-board-preclaim-1440.png`).** Session-only
intake, “We never send email or texts for you.”, Highlight Library in the
rail. This is the signed-out conversion path the cleanup had to keep.

## Authenticated pass — blocked, not skipped-as-passed

Missing in this environment (names only; values were never present):

- Clerk server key (`CLERK_SECRET_KEY`)
- Clerk publishable key (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` or `CLERK_PUBLISHABLE_KEY`)
- athlete test identity (`E2E_USER_A_EMAIL` or `CLERK_TEST_USER_A_EMAIL`)
- parent test identity (`E2E_USER_B_EMAIL` or `CLERK_TEST_USER_B_EMAIL`)
- coach test identity (`E2E_USER_C_EMAIL` or `CLERK_TEST_USER_C_EMAIL`)
- preview `DATABASE_URL` / `PREVIEW_DATABASE_ASSERTION`

Without them the capture script recorded the anonymous redirects rather than
photographing a login page and calling it a tool:

- `/dashboard` → `/sign-in`
- `/dashboard/athlete-graph` → `/sign-in`
- `/dashboard/intelligence` → `/sign-in`
- `/dashboard/passport` → `/sign-in`
- `/dashboard/autopilot` → `/sign-in`
- `/dashboard/support-team` → `/sign-in`
- `/dashboard/recruiting-fitmap` stayed on itself in this local build: that
  route still resolves an athlete once claimed, but the unsigned pre-claim
  FitMap is a live nested workflow, not a populated athlete screen. It is
  not counted as a populated capture.

Parent and coach board variants also need the parent/coach identities and a
relationship created through the application. Fixture display names, once
those identities exist, are Preview Athlete Reed, Preview Parent Cole, and
Preview Coach Hayes.

Canonical credential file: `e2e/.env.clerk.testing.local` (gitignored).
Legacy alias: repo-root `.env.clerk.testing.local`.
