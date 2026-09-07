# Highlight Library maintenance

The Highlight Library (`/dashboard/highlights`) lists public football highlight
reels that other people posted on Hudl and X. Athlete Houze stores no video
files, copies no film, and runs no ingestion service. Each entry is a small
record of metadata plus a validated source URL, and each clip plays through the
source platform's own player.

Because the film belongs to other people and can disappear or be withdrawn at
any time, the catalog needs a human pass. This document is that procedure.

## What the catalog is

| File | Role |
| --- | --- |
| `src/lib/highlights/source-url.ts` | Parses and validates candidate URLs. Only exact Hudl and X hosts and path shapes pass. |
| `src/lib/highlights/schema.ts` | Entry shape plus the honesty rules (no stored markup, no direct media URLs, no ranking claim without a named source and date). |
| `src/lib/highlights/curated-highlights.v1.ts` | The versioned curated metadata file. |
| `src/lib/highlights/catalog.ts` | Read side: published filtering, facets, search, and shareable URLs. |
| `src/lib/highlights/highlights.test.ts` | Fails the build on an invalid or dishonest entry. |

`npm test` validates the whole catalog on every run, so a broken entry cannot
ship quietly.

## Recheck pass

Run a recheck at least once per competitive season, and immediately after any
report that a clip is broken.

For each entry in `curated-highlights.v1.ts`:

1. **Confirm the source still resolves.** Open `sourceUrl`. For Hudl, also
   confirm `https://www.hudl.com/embed/video/3/<accountId>/<videoId>` returns
   `200`; that is the URL the player uses. For X, confirm the post is still
   public through `https://publish.twitter.com/oembed?url=<sourceUrl>`.
2. **Re-read the metadata off the source, not from memory.** Athlete name,
   school, city, state, class year, positions, title, and duration must still
   match what the source states. If the source changed, update the entry to
   match the source; never keep a value the source no longer supports.
3. **Update `checkedAt`** to the date you did the check.
4. **Update `revisedOn`** on the catalog object once the whole pass is done.

If a clip's metadata now conflicts with the source in a way you cannot resolve,
retire the entry rather than guessing.

## Removing a clip

Never delete an entry's id and never reuse an id for a different clip. A stale
deep link (`?clip=<id>`) must resolve to an honest "no longer in the library"
message, not silently to some other athlete's film.

Set `editorialStatus` instead:

- `hidden` — temporarily out of the library while you re-verify it. Use this
  when a source is intermittently unreachable.
- `retired` — permanently out of the library. Use this when the source made the
  film private, deleted it, or asked for it to come down.

Only `published` entries are ever listed or playable.

### Takedown requests

Treat any request from the athlete, a parent or guardian, a coach, a school, or
the hosting platform as sufficient on its own. No justification is required and
no review is needed.

1. Set `editorialStatus` to `retired` on the entry.
2. Add the date and the fact that removal was requested to `provenanceNote`.
   Do not record who asked or any personal detail about them.
3. Ship the change.

The clip stops appearing immediately on deploy because the library reads only
published entries at request time.

## Adding a clip

1. Get the public source URL. Only `hudl.com` reel pages and `x.com` /
   `twitter.com` status URLs are accepted; the parser rejects everything else,
   including Hudl profile pages, Hudl embed URLs, and X search or `i/` paths.
2. Fetch the source and read the metadata off it. Copy the title verbatim.
   Leave a field `null` when the source does not state it — an unlisted
   position stays unlisted, and a missing class year stays missing.
3. Record `sourceObservedHashtags` only from hashtags that are literally on the
   source post. A hashtag is the author's own label: it is never evidence of an
   offer, a commitment, a ranking, or film quality, and the validator rejects
   any hashtag that implies one.
4. Leave `ranking` as `null` unless you have a named publisher and the date you
   read the ranking. Without both, the clip is shown as "Featured highlight".
5. Put anything you concluded yourself in `editorialSkillTags`, never mixed
   into the source's own fields, and only after actually watching the film.
6. Set `checkedAt` to today and `editorialStatus` to `published`.
7. Run `npm test` and `npm run typecheck`.

## Known discovery limits

These are real constraints, recorded so nobody assumes the catalog is broader
than it is:

- **X hashtag discovery does not work here.** X search requires a login and
  this project has no X API credential, so a query such as
  `(#highschoolfootball OR #collegerecruit OR #d1bound) filter:videos` cannot
  be run. Every X entry was reached one post at a time through links published
  on third-party pages, and each one turned out to carry no hashtags. The
  hashtag filter therefore has no values today and is not rendered; the library
  says so on the page rather than showing an empty control.
- **Hudl publishes no oEmbed endpoint.** Both `/oembed` and `/api/oembed`
  return `404`. Hudl does serve `hudl.com/embed/video/3/<accountId>/<videoId>`,
  and that documented embed player is what the library uses.
- **Hudl exposes MP4 URLs on rotating media hosts.** These are deliberately not
  used and the validator rejects them if one ever lands in an entry field.
  Scraping or rehosting film is out of scope for this feature.

## Adding a new catalog version

Bump the version rather than rewriting history when the curation rules
themselves change:

1. Copy `curated-highlights.v1.ts` to `curated-highlights.v2.ts`.
2. Set `version: 2` and a new `revisedOn`.
3. Point `catalog.ts` at the new file.
4. Keep the old file in the repository so a prior published set stays auditable.
