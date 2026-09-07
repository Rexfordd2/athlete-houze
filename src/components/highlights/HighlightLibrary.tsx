import Link from "next/link";
import { cn } from "@/lib/cn";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { HighlightFilters } from "./HighlightFilters";
import { HighlightPlayer } from "./HighlightPlayer";
import { HighlightPlayerFocus } from "./HighlightPlayerFocus";
import {
  buildHighlightFacets,
  filterHighlights,
  findPublishedHighlight,
  highlightFiltersAreActive,
  highlightLibraryHref,
  highlightLocationLabel,
  highlightSourceRef,
  listPublishedHighlights,
  HIGHLIGHT_CATALOG_REVISED_ON,
  HIGHLIGHT_CATALOG_VERSION,
  type HighlightFilterState,
} from "@/lib/highlights/catalog";
import {
  formatHighlightDuration,
  highlightFeatureLabel,
  type CuratedHighlight,
} from "@/lib/highlights/schema";
import { HIGHLIGHT_PROVIDER_LABELS } from "@/lib/highlights/source-url";

/**
 * Highlight Library surface.
 *
 * Watching comes first. The selected clip's player is the top of the page on a
 * phone and the right-hand pane on a desktop, and every result links to
 * `#highlight-player`, so tapping a reel moves both the viewport and keyboard
 * focus onto the player heading instead of leaving the viewer to scroll past
 * the catalog. Selection and filters live in the URL (`?clip=`), which makes a
 * clip shareable, survives reload, and structurally guarantees the single
 * active player the embed policy requires.
 *
 * Verification detail sits behind a disclosure. It is the reason a clip is
 * listed at all, but it is not what someone came to read.
 */

const PLAYER_ANCHOR = "highlight-player";

const IDENTITY_SOURCE_COPY: Record<CuratedHighlight["identityConfidence"], string> = {
  source_page_metadata: "Identity read from the source page",
  source_account_self_reported: "Identity as the posting account states it",
  unstated: "No identity stated by the source",
};

/** Position and class, the two facts a viewer scans a reel list for. */
function reelLine(entry: CuratedHighlight): string {
  const parts: string[] = [];
  if (entry.positions.length > 0) parts.push(entry.positions.join(" / "));
  if (entry.gradYear !== null) parts.push(`Class of ${entry.gradYear}`);
  return parts.join(" · ");
}

function detailLine(entry: CuratedHighlight): string {
  const parts: string[] = [];
  const reel = reelLine(entry);
  if (reel) parts.push(reel);
  const location = highlightLocationLabel(entry);
  if (location) parts.push(location);
  return parts.join(" · ");
}

function initialsFor(entry: CuratedHighlight): string {
  const source = entry.athleteName ?? entry.title;
  const initials = source
    .split(/\s+/)
    .filter((word) => /[A-Za-z]/.test(word))
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
  return initials || "AH";
}

/**
 * Local reel art.
 *
 * Neither provider offers a thumbnail this library can honestly use: X serves
 * post media only through its widget, and Hudl's only page image lives on a
 * rotating media host that the catalog validator refuses and that would go
 * stale on its own. So the reel art is drawn here — no third-party request is
 * made until the viewer asks for a player.
 */
function ReelArt({
  entry,
  selected,
}: {
  entry: CuratedHighlight;
  selected: boolean;
}) {
  const duration = formatHighlightDuration(entry.durationSeconds);

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex aspect-video w-24 shrink-0 items-center justify-center overflow-hidden rounded-sm border sm:w-32",
        entry.provider === "hudl"
          ? "border-electric/25 bg-gradient-to-br from-electric/25 via-black/70 to-black"
          : "border-white/20 bg-gradient-to-br from-white/20 via-black/70 to-black",
      )}
    >
      <span className="absolute left-1.5 top-1 font-display text-xl leading-none text-white/15">
        {initialsFor(entry)}
      </span>
      <svg
        viewBox="0 0 24 24"
        className={cn(
          "relative h-7 w-7 drop-shadow",
          selected ? "text-gold" : "text-white/80",
        )}
        fill="currentColor"
      >
        <circle cx="12" cy="12" r="11" className="fill-black/45" />
        <path d="M9.5 7.8v8.4L16.7 12z" />
      </svg>
      {duration ? (
        <span className="absolute bottom-1 right-1 rounded-sm bg-black/75 px-1 font-hud text-[10px] leading-4 text-white">
          {duration}
        </span>
      ) : null}
    </span>
  );
}

function HighlightReel({
  entry,
  filters,
  selected,
}: {
  entry: CuratedHighlight;
  filters: HighlightFilterState;
  selected: boolean;
}) {
  const line = reelLine(entry);
  const duration = formatHighlightDuration(entry.durationSeconds);

  return (
    <li>
      <Link
        href={highlightLibraryHref(filters, {
          clipId: entry.id,
          hash: PLAYER_ANCHOR,
        })}
        prefetch={false}
        aria-current={selected ? "true" : undefined}
        className={cn(
          "flex items-center gap-3 rounded-sm border p-2 transition",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
          selected
            ? "border-gold/45 bg-gold/10"
            : "border-white/10 bg-black/20 hover:border-white/25 hover:bg-white/[0.05]",
        )}
      >
        <ReelArt entry={entry} selected={selected} />
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className="block truncate text-base font-semibold text-white">
            {entry.athleteName ?? entry.title}
          </span>
          {line ? (
            <span className="block truncate text-sm text-white/70">{line}</span>
          ) : null}
          {entry.school ? (
            <span className="block truncate text-sm text-muted">{entry.school}</span>
          ) : null}
          <span className="block font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            {selected ? "Now playing · " : ""}
            {HIGHLIGHT_PROVIDER_LABELS[entry.provider]}
            {duration ? ` · ${duration}` : ""}
          </span>
        </span>
      </Link>
    </li>
  );
}

function HighlightDetail({ entry }: { entry: CuratedHighlight }) {
  const ref = highlightSourceRef(entry);
  const duration = formatHighlightDuration(entry.durationSeconds);
  const meta = detailLine(entry);

  return (
    <GlassPanel accentColor="#3c9dff" className="space-y-5" id="highlight-detail">
      <div className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
          {highlightFeatureLabel(entry)}
        </p>
        {/*
         * The anchor every result links to. `tabIndex={-1}` lets the browser
         * move keyboard focus here on a fragment navigation, so a phone viewer
         * lands on the player rather than back at the top of the catalog.
         */}
        <h2
          id={PLAYER_ANCHOR}
          tabIndex={-1}
          className="scroll-mt-20 font-display text-2xl leading-tight text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          {entry.athleteName ?? entry.title}
        </h2>
        {meta ? <p className="text-sm text-white/80">{meta}</p> : null}
        <p className="text-sm text-muted">{entry.title}</p>
      </div>

      <HighlightPlayerFocus anchorId={PLAYER_ANCHOR} clipId={entry.id} />

      <HighlightPlayer
        key={entry.id}
        provider={entry.provider}
        embedMode={entry.embedMode}
        embedUrl={ref.provider === "hudl" ? ref.embedUrl : null}
        statusId={ref.provider === "x" ? ref.videoId : null}
        sourceUrl={ref.canonicalUrl}
        title={entry.title}
        attributionLabel={entry.attributionLabel}
      />

      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            Posted by
          </dt>
          <dd className="mt-1 text-white/85">
            {entry.attributionUrl ? (
              <a
                href={entry.attributionUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex min-h-11 items-center text-electric underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                {entry.attributionLabel}
              </a>
            ) : (
              entry.attributionLabel
            )}
          </dd>
        </div>
        <div>
          <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            Source
          </dt>
          <dd className="mt-1 text-white/85">
            {HIGHLIGHT_PROVIDER_LABELS[entry.provider]}
            {entry.publishedAt ? ` · posted ${entry.publishedAt}` : ""}
            {duration ? ` · ${duration}` : ""}
          </dd>
        </div>
        {entry.filmSeasonLabel ? (
          <div>
            <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              Film the source names
            </dt>
            <dd className="mt-1 text-white/85">{entry.filmSeasonLabel}</dd>
          </div>
        ) : null}
      </dl>

      <details className="border-t border-white/10 pt-4">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-hud text-[10px] uppercase tracking-[0.18em] text-muted transition hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60">
          How this clip was checked
        </summary>
        <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              Identity
            </dt>
            <dd className="mt-1 text-white/85">
              {IDENTITY_SOURCE_COPY[entry.identityConfidence]}
            </dd>
          </div>
          <div>
            <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              Hashtags on the post
            </dt>
            <dd className="mt-1 text-white/85">
              {entry.sourceObservedHashtags.length > 0
                ? entry.sourceObservedHashtags.join(" ")
                : "None"}
            </dd>
          </div>
          <div>
            <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              Last checked
            </dt>
            <dd className="mt-1 text-white/85">{entry.checkedAt}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          {entry.provenanceNote}
        </p>
      </details>
    </GlassPanel>
  );
}

export function HighlightLibrary({
  filters,
  selectedClipId,
}: {
  filters: HighlightFilterState;
  selectedClipId: string | null;
}) {
  const all = listPublishedHighlights();
  const facets = buildHighlightFacets(all);
  const results = filterHighlights(all, filters);
  const filtersActive = highlightFiltersAreActive(filters);

  const requested = findPublishedHighlight(selectedClipId);
  const requestedIsVisible =
    requested !== null && results.some((entry) => entry.id === requested.id);
  const selected = requestedIsVisible ? requested : (results[0] ?? null);

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Highlight Library
        </p>
        <h1 className="font-display text-3xl text-white">
          Curated public football film
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-white/80">
          Public highlight reels posted by athletes and their families on Hudl
          and X, checked one at a time and played through each platform&apos;s own
          player. This is film to study — not a ranking, not a recruiting list,
          and not your own record.
        </p>
      </header>

      <HighlightFilters
        filters={filters}
        facets={facets}
        resultCount={results.length}
        totalCount={all.length}
        filtersActive={filtersActive}
      />

      {selectedClipId && !requested ? (
        <p
          role="status"
          className="rounded-sm border border-white/15 bg-black/25 px-4 py-3 text-sm text-white/85"
        >
          That clip is no longer in the library. It may have been removed
          because the source made it private or asked for it to come down.
        </p>
      ) : null}

      {results.length === 0 ? (
        <GlassPanel className="space-y-3">
          <h2 className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
            No clips match these filters
          </h2>
          <p className="text-sm text-white/85">
            The library is a small curated set, so most single filters will
            narrow it to nothing. Clear the filters to see everything that is
            verified today.
          </p>
          <Link
            href={highlightLibraryHref({
              query: "",
              position: "",
              gradYear: "",
              source: "all",
              hashtag: "",
            })}
            prefetch={false}
            className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white transition hover:border-gold/40 hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Show all clips
          </Link>
        </GlassPanel>
      ) : (
        /*
         * The player is first in the document, so a phone opens on film and a
         * screen reader reaches it before the catalog. On a desktop the browse
         * list moves back to the left column and scrolls within its own bounds
         * beside the player.
         */
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:items-start">
          {selected ? (
            <div className="order-1 lg:order-2">
              <HighlightDetail entry={selected} />
            </div>
          ) : null}

          <section
            aria-labelledby="highlight-results-heading"
            className="order-2 space-y-3 lg:order-1 lg:max-h-[calc(100vh-9rem)] lg:overflow-y-auto lg:pr-1"
          >
            <h2
              id="highlight-results-heading"
              className="font-hud text-xs uppercase tracking-[0.2em] text-gold"
            >
              {filtersActive ? "Matching clips" : "All clips"}
            </h2>
            <ul aria-labelledby="highlight-results-heading" className="space-y-2">
              {results.map((entry) => (
                <HighlightReel
                  key={entry.id}
                  entry={entry}
                  filters={filters}
                  selected={selected?.id === entry.id}
                />
              ))}
            </ul>
          </section>
        </div>
      )}

      <p className="text-xs leading-relaxed text-muted">
        Curated catalog v{HIGHLIGHT_CATALOG_VERSION}, last reviewed{" "}
        {HIGHLIGHT_CATALOG_REVISED_ON}. Each clip belongs to whoever posted it
        and stays on Hudl or X; Athlete Houze stores no video files and copies
        no film. If a clip should not be listed here, it is removed on request.
      </p>
    </div>
  );
}
