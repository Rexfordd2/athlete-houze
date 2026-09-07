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
| `src/lib/highlights/curation.ts` | Curation-time rules: reading provider payloads, drafting an entry, counting coverage. |
| `scripts/verify-highlight-sources.ts` | `npm run highlights:verify`: rechecks every source, and imports one candidate. |
| `src/lib/highlights/highlights.test.ts` | Fails the build on an invalid or dishonest entry. |
| `src/lib/highlights/curation.test.ts` | Covers the curation rules against captured provider payloads. |

`npm test` validates the whole catalog on every run, so a broken entry cannot
ship quietly. It does not reach the network: whether a source is still live is
what `npm run highlights:verify` answers.

## Recheck pass

Run a recheck at least once per competitive season, and immediately after any
report that a clip is broken.

```
npm run highlights:verify
```

That checks every published entry against the provider itself and exits
non-zero if any of it no longer holds:

- **Hudl** — the reel page and `hudl.com/embed/video/3/<accountId>/<videoId>`
  must both return `200`. That embed URL is what the player loads.
- **X** — `publish.twitter.com/oembed` must still return the post, which is
  what establishes that it is public. The embed payload X's own widget script
  requests (`cdn.syndication.twimg.com/tweet-result`) must still report native
  video, and its hashtag list, publish date, and video duration must still
  match the entry. oEmbed alone cannot tell a photo from a video and states no
  duration, which is why both reads are used.

Neither read is ever made at request time, and no media URL is stored.

Then, by hand:

1. **Re-read the metadata off the source, not from memory.** Athlete name,
   school, city, state, class year, positions, title, and duration must still
   match what the source states. If the source changed, update the entry to
   match the source; never keep a value the source no longer supports.
2. **Update `checkedAt`** to the date you did the check.
3. **Update `revisedOn`** on the catalog object once the whole pass is done.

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

Discovery is a human step. Find a candidate however you honestly can — a post
linked from a publisher page, a link someone sent you — then hand its canonical
URL to the import path:

```
npm run highlights:verify -- --candidate https://x.com/<handle>/status/<id>
```

That refuses a URL no permitted provider serves, refuses a post already in the
catalog, refuses a post with no native video, and otherwise prints a draft
entry containing only what the provider stated: author, publish date, duration,
and the post's exact hashtags. The draft is run through the catalog validator
before it is printed, so an unpublishable draft says why.

Then finish the entry by hand:

1. **Read the rest of the metadata off the source.** Copy the title verbatim.
   Leave a field `null` when the source does not state it — an unlisted
   position stays unlisted, and a missing class year stays missing. A tag such
   as `#RunningBack` is the author's label, not a stated position: leave the
   position empty and let the tag speak for itself.
2. **Keep `sourceObservedHashtags` exactly as observed**, in the author's own
   casing, from that post only. A hashtag is never evidence of an offer, a
   commitment, a ranking, or film quality, and the validator rejects any
   hashtag that implies one. `highlights:verify` fails if a recorded tag is not
   on the post, or if the post carries a tag the entry does not record.
3. **Leave `ranking` as `null`** unless you have a named publisher, the date you
   read the ranking, and the class and context it applies to. Without all of
   that the clip is shown as "Featured highlight", never "Top recruit".
4. Put anything you concluded yourself in `editorialSkillTags`, never mixed
   into the source's own fields, and only after actually watching the film.
5. Give the entry a stable id, set `checkedAt` to today, and set
   `editorialStatus` to `published`.
6. Run `npm test`, `npm run typecheck`, and `npm run highlights:verify`.

## Coverage today

Reported by `npm run highlights:verify`, last run on 2026-09-07 against every
published entry:

| Measure | Count |
| --- | --- |
| Usable videos (published and embeddable) | 20 |
| Entries carrying any observed hashtag | 4 |
| `#highschoolfootball` | 3 |
| `#collegerecruit` | 0 |
| `#d1bound` | 0 |
| Entries with verified ranking provenance | 0 |

**`#collegerecruit` and `#d1bound` are uncovered. That is a blocked content
requirement, not a finished one.** Closing it needs one of:

- an X API credential for `GET /2/tweets/search/recent`, run as
  `(#highschoolfootball OR #collegerecruit OR #d1bound) has:media`, or
- canonical post URLs supplied by hand, which the import path above verifies.

Nothing else is acceptable. A tag is never attached to a clip that does not
carry it, and no clip is invented to fill a gap.

## Known discovery limits

These are real constraints, recorded so nobody assumes the catalog is broader
than it is. They stay out of the customer UI on purpose: a family looking for
film does not need to read about our credentials.

- **X hashtag search does not work here.** It requires a login and this project
  has no X API credential, so a query such as
  `(#highschoolfootball OR #collegerecruit OR #d1bound) filter:videos` cannot
  be run. Candidates were instead found through canonical post links published
  on third-party pages and verified one at a time. A sweep of roughly 2,950
  such candidate posts yielded 115 hashtag-carrying video posts, of which three
  carried `#HighSchoolFootball` and none carried `#collegerecruit` or
  `#d1bound`; those three are in the catalog. Mirror sites that reprint post
  text (`tweetlook`, `instalker`, `vanlett`) publish no canonical status URLs
  and refuse automated requests, so they are a dead end for this.
- **Search results are not proof.** A search result showing a hashtag is a
  candidate and nothing more. Public availability, native video, and the
  hashtag list all come from X's own endpoints, through the import path above.
- **No provider thumbnail is usable.** X serves post media only through its
  widget. Hudl's only page image lives on a rotating media host that the
  validator refuses and whose URL expires on its own, so it would break
  silently. The reel list therefore draws its own art locally, which also keeps
  the page from contacting a provider before the viewer asks for a player.
- **Hudl publishes no oEmbed endpoint.** Both `/oembed` and `/api/oembed`
  return `404`. Hudl does serve `hudl.com/embed/video/3/<accountId>/<videoId>`,
  and that documented embed player is what the library uses.
- **Hudl exposes MP4 URLs on rotating media hosts.** These are deliberately not
  used and the validator rejects them if one ever lands in an entry field.
  Scraping or rehosting film is out of scope for this feature.

## Athlete Houze film is reserved, not offered

`origin: "athlete_houze_film"` and `ownedAthleteId` exist so an athlete's own
film can join this schema later. No entry uses them, and the library shows no
upload or submission control, because publishing an athlete's own film needs
authenticated identity, rights and guardian consent, moderation, and a real
publication path. Offering the control before any of that exists would be a
promise the product cannot keep.

## Adding a new catalog version

Bump the version rather than rewriting history when the curation rules
themselves change:

1. Copy `curated-highlights.v1.ts` to `curated-highlights.v2.ts`.
2. Set `version: 2` and a new `revisedOn`.
3. Point `catalog.ts` at the new file.
4. Keep the old file in the repository so a prior published set stays auditable.
