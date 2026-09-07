import Link from "next/link";
import {
  HIGHLIGHT_LIBRARY_PATH,
  type HighlightFacets,
  type HighlightFilterState,
} from "@/lib/highlights/catalog";

/**
 * Compact filter toolbar for the Highlight Library.
 *
 * A plain GET form on purpose: filters are in the URL, so a filtered view is
 * shareable and reloadable, and the toolbar works before hydration and with
 * JavaScript unavailable. The hashtag control only renders when a curated
 * source actually carries a hashtag, so there is no dead control.
 */

const CONTROL_CLASS =
  "min-h-11 w-full rounded-sm border border-white/15 bg-black/40 px-3 text-sm text-white " +
  "focus:border-gold/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60";

const LABEL_CLASS = "block text-sm font-medium text-white/70";

export function HighlightFilters({
  filters,
  facets,
  resultCount,
  totalCount,
  filtersActive,
}: {
  filters: HighlightFilterState;
  facets: HighlightFacets;
  resultCount: number;
  totalCount: number;
  filtersActive: boolean;
}) {
  return (
    <form
      method="get"
      action={HIGHLIGHT_LIBRARY_PATH}
      className="space-y-4 rounded-sm border border-white/10 bg-black/25 p-4"
      aria-label="Filter highlights"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
          <label className={LABEL_CLASS} htmlFor="highlight-search">
            Search
          </label>
          <input
            id="highlight-search"
            name="q"
            type="search"
            defaultValue={filters.query}
            placeholder="Name, school, position"
            autoComplete="off"
            className={CONTROL_CLASS}
          />
        </div>

        <div className="space-y-1.5">
          <label className={LABEL_CLASS} htmlFor="highlight-position">
            Position
          </label>
          <select
            id="highlight-position"
            name="position"
            defaultValue={filters.position}
            className={CONTROL_CLASS}
          >
            <option value="">Any position</option>
            {facets.positions.map((position) => (
              <option key={position} value={position}>
                {position}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className={LABEL_CLASS} htmlFor="highlight-class">
            Class
          </label>
          <select
            id="highlight-class"
            name="class"
            defaultValue={filters.gradYear}
            className={CONTROL_CLASS}
          >
            <option value="">Any class</option>
            {facets.gradYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className={LABEL_CLASS} htmlFor="highlight-source">
            Source
          </label>
          <select
            id="highlight-source"
            name="source"
            defaultValue={filters.source}
            className={CONTROL_CLASS}
          >
            {facets.sources.map((option) => (
              <option key={option.value} value={option.value}>
                {`${option.label} (${option.count})`}
              </option>
            ))}
          </select>
        </div>

        {facets.hashtags.length > 0 ? (
          <div className="space-y-1.5">
            <label className={LABEL_CLASS} htmlFor="highlight-tag">
              Hashtag on the post
            </label>
            <select
              id="highlight-tag"
              name="tag"
              defaultValue={filters.hashtag}
              className={CONTROL_CLASS}
            >
              <option value="">Any hashtag</option>
              {facets.hashtags.map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className="inline-flex min-h-11 items-center rounded-sm bg-gold/90 px-4 py-2 text-sm font-semibold text-carbon transition hover:bg-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Apply filters
        </button>
        {filtersActive ? (
          <Link
            href={HIGHLIGHT_LIBRARY_PATH}
            prefetch={false}
            className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white transition hover:border-gold/40 hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Clear filters
          </Link>
        ) : null}
        <p aria-live="polite" className="text-sm text-muted">
          {filtersActive
            ? `${resultCount} of ${totalCount} clips match.`
            : `${totalCount} clips.`}
        </p>
      </div>

      {facets.hashtags.length === 0 ? (
        <p className="text-xs leading-relaxed text-muted">
          No hashtag filter is shown because none of the curated posts carries a
          hashtag. Hashtag search on X requires a login or an API credential
          that this project does not have, so hashtags were never used to find
          these clips — and a hashtag would only ever be the author&apos;s own
          label, never proof of an offer, a commitment, or a ranking.
        </p>
      ) : null}
    </form>
  );
}
