import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { HighlightFilters } from "./HighlightFilters";
import { HighlightPlayer } from "./HighlightPlayer";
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
 * Filters and results lead; the selected clip's player is a detail view. The
 * selection lives in the URL (`?clip=`), which makes a clip shareable and
 * structurally guarantees the single active player the embed policy requires.
 */

const IDENTITY_SOURCE_COPY: Record<CuratedHighlight["identityConfidence"], string> = {
  source_page_metadata: "Identity read from the source page",
  source_account_self_reported: "Identity as the posting account states it",
  unstated: "No identity stated by the source",
};

function metaLine(entry: CuratedHighlight): string {
  const parts: string[] = [];
  if (entry.positions.length > 0) parts.push(entry.positions.join(" / "));
  if (entry.gradYear !== null) parts.push(`Class of ${entry.gradYear}`);
  const location = highlightLocationLabel(entry);
  if (location) parts.push(location);
  return parts.join(" · ");
}

function HighlightCard({
  entry,
  filters,
  selected,
}: {
  entry: CuratedHighlight;
  filters: HighlightFilterState;
  selected: boolean;
}) {
  const duration = formatHighlightDuration(entry.durationSeconds);
  const meta = metaLine(entry);

  return (
    <li>
      <Link
        href={highlightLibraryHref(filters, { clipId: entry.id })}
        prefetch={false}
        aria-current={selected ? "true" : undefined}
        className={[
          "flex min-h-11 flex-col gap-1 rounded-sm border px-4 py-3 transition",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
          selected
            ? "border-gold/45 bg-gold/10"
            : "border-white/10 bg-black/20 hover:border-white/25 hover:bg-white/[0.05]",
        ].join(" ")}
      >
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-base font-semibold text-white">
            {entry.athleteName ?? entry.title}
          </span>
          <span className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            {HIGHLIGHT_PROVIDER_LABELS[entry.provider]}
            {duration ? ` · ${duration}` : ""}
          </span>
        </span>
        {meta ? <span className="text-sm text-white/70">{meta}</span> : null}
        {entry.school ? (
          <span className="text-sm text-muted">{entry.school}</span>
        ) : null}
        <span className="truncate text-xs text-muted">{entry.title}</span>
      </Link>
    </li>
  );
}

function HighlightDetail({ entry }: { entry: CuratedHighlight }) {
  const ref = highlightSourceRef(entry);
  const duration = formatHighlightDuration(entry.durationSeconds);
  const meta = metaLine(entry);

  return (
    <GlassPanel accentColor="#3c9dff" className="space-y-5" id="highlight-detail">
      <div className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
          {highlightFeatureLabel(entry)}
        </p>
        <h2 className="font-display text-2xl leading-tight text-white">
          {entry.athleteName ?? entry.title}
        </h2>
        {meta ? <p className="text-sm text-white/80">{meta}</p> : null}
        <p className="text-sm text-muted">{entry.title}</p>
      </div>

      <HighlightPlayer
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

      <p className="border-t border-white/10 pt-4 text-xs leading-relaxed text-muted">
        {entry.provenanceNote}
      </p>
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
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
          <section aria-labelledby="highlight-results-heading" className="space-y-3">
            <h2
              id="highlight-results-heading"
              className="font-hud text-xs uppercase tracking-[0.2em] text-gold"
            >
              {filtersActive ? "Matching clips" : "All clips"}
            </h2>
            <ul aria-labelledby="highlight-results-heading" className="space-y-2">
              {results.map((entry) => (
                <HighlightCard
                  key={entry.id}
                  entry={entry}
                  filters={filters}
                  selected={selected?.id === entry.id}
                />
              ))}
            </ul>
          </section>

          {selected ? <HighlightDetail entry={selected} /> : null}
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
