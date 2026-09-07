# Football beta cleanup — screenshot inventory

Captured 2026-09-07 against a locally built production server at
`http://127.0.0.1:3100`, at `86ad9a748772d213db51625b5facba554fbe53e0`.
Reproduce with:

```
npm run build
npx next start --port 3100
npx tsx scripts/capture-cleanup-screenshots.ts
```

Files land in `artifacts/screenshots/cleanup/` (gitignored) and, when this
agent's store is available, `/opt/cursor/artifacts/screenshots/cleanup-wp7/`.
This inventory is the committed record so a reviewer does not need either path.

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
| `highlight-library-player-loaded-*.png` | Viewer asked for the player | 1440, 768, 390, 320 |
| `highlight-library-player-fallback-*.png` | Provider refused; “Open on X” still offered | 1440, 768, 390, 320 |
| `tool-drawer-open-*.png` | Mobile drawer over the library | 768, 390, 320 |

## Inspected, not just counted

**Desktop library (`highlight-library-1440.png`).** Filters lead. Hashtag
control is present because the catalog has observed tags. No paragraph about
missing project credentials. Browse list on the left, player on the right.
Selected reel is Parrish Myers III. Player is idle: “Load X player” and
“Open on X”. Attribution is “Posted by Parrish Myers III (@Parrish22_717)
on X.” once — the catalog label already ends in the provider name. Feature
label is “Featured film”.

**Phone library (`highlight-library-390.png`).** Player is above the catalog,
so a tap does not have to scroll past 20 rows to watch. Same idle player and
source link.

**Provider refusal (`highlight-library-player-fallback-1440.png`).** The
player hosts were blocked. Status is “The X player did not load…”, with
“Try loading again” and “Open on X” still on the page. It does not say
“Playing”.

**Empty filter (`highlight-library-empty-1440.png`).** Search
`zzzz-no-such-athlete` yields “NO CLIPS MATCH THESE FILTERS”, “0 of 20 clips
match.”, “Clear filters”, and “Show all clips”.

**Drawer at 320 (`tool-drawer-open-320.png`).** The panel is the full
viewport. Close control is inside the dialog. The nine tools plus Settings
are listed; Highlight Library is the current page.

**Pre-claim board (`recruiting-board-preclaim-1440.png`).** Session-only
intake, “We never send email or texts for you.”, Highlight Library in the
rail. This is the signed-out conversion path the cleanup had to keep.

## Authenticated pass — not run

Missing in this environment:

- Clerk server key (`CLERK_SECRET_KEY`)
- Clerk publishable key (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` or `CLERK_PUBLISHABLE_KEY`)
- athlete test identity (`E2E_USER_A_EMAIL` or `CLERK_TEST_USER_A_EMAIL`)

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

Parent and coach board variants also need `E2E_USER_B_EMAIL` /
`E2E_USER_C_EMAIL` and a relationship created through the application.
