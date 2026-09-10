/**
 * Read side of the Highlight Library.
 *
 * The catalog is a curated static file, so there is no ingestion service, no
 * background fetching, and no athlete data involved. This module validates the
 * file, hides anything not marked published, and turns a URL query into a
 * filtered list plus the facets that actually have values.
 */

import { HIGHLIGHT_LIBRARY_PATH } from "@/lib/athlete-houze/athlete-nav";
import { CURATED_HIGHLIGHTS_V1 } from "./curated-highlights.v1";
import {
  validateCuratedCatalog,
  type CuratedHighlight,
  type CuratedHighlightCatalog,
} from "./schema";
import {
  HIGHLIGHT_PROVIDER_LABELS,
  requireHighlightSourceUrl,
  type HighlightProvider,
  type HighlightSourceRef,
} from "./source-url";

export { HIGHLIGHT_LIBRARY_PATH };

const CATALOG: CuratedHighlightCatalog = CURATED_HIGHLIGHTS_V1;

export const HIGHLIGHT_CATALOG_VERSION = CATALOG.version;
export const HIGHLIGHT_CATALOG_REVISED_ON = CATALOG.revisedOn;

/** The live catalog, exported for validation tests. */
export function curatedHighlightCatalog(): CuratedHighlightCatalog {
  return CATALOG;
}

/**
 * Published entries only. A clip pulled for review or removed at a source's
 * request stops appearing here without its id being reused.
 */
export function listPublishedHighlights(): readonly CuratedHighlight[] {
  return CATALOG.entries.filter((entry) => entry.editorialStatus === "published");
}

export function findPublishedHighlight(id: string | null | undefined): CuratedHighlight | null {
  const wanted = id?.trim();
  if (!wanted) return null;
  return listPublishedHighlights().find((entry) => entry.id === wanted) ?? null;
}

/**
 * The provider reference used for rendering. Reparsed from the canonical URL
 * every time, so a rendered embed or link can only ever come from a URL that
 * still passes validation.
 */
export function highlightSourceRef(entry: CuratedHighlight): HighlightSourceRef {
  return requireHighlightSourceUrl(entry.sourceUrl);
}

export const ALL_SOURCES = "all";

export interface HighlightFilterState {
  query: string;
  position: string;
  gradYear: string;
  source: string;
  hashtag: string;
}

export const EMPTY_HIGHLIGHT_FILTERS: HighlightFilterState = {
  query: "",
  position: "",
  gradYear: "",
  source: ALL_SOURCES,
  hashtag: "",
};

function firstParam(
  params: Record<string, string | string[] | undefined>,
  key: string,
): string {
  const raw = params[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" ? value.trim().slice(0, 80) : "";
}

/**
 * Read filters out of the URL. Unknown values fall back to "no filter" rather
 * than producing an error page, so a stale or hand-edited link still renders.
 */
export function resolveHighlightFilters(
  params: Record<string, string | string[] | undefined>,
): HighlightFilterState {
  const entries = listPublishedHighlights();
  const facets = buildHighlightFacets(entries);

  const position = firstParam(params, "position");
  const gradYear = firstParam(params, "class");
  const source = firstParam(params, "source");
  const hashtag = firstParam(params, "tag");

  return {
    query: firstParam(params, "q"),
    position: facets.positions.includes(position) ? position : "",
    gradYear: facets.gradYears.includes(gradYear) ? gradYear : "",
    source: facets.sources.some((option) => option.value === source)
      ? source
      : ALL_SOURCES,
    hashtag: facets.hashtags.includes(hashtag) ? hashtag : "",
  };
}

export function highlightFiltersAreActive(state: HighlightFilterState): boolean {
  return (
    state.query !== "" ||
    state.position !== "" ||
    state.gradYear !== "" ||
    state.hashtag !== "" ||
    (state.source !== "" && state.source !== ALL_SOURCES)
  );
}

export interface HighlightSourceOption {
  value: string;
  label: string;
  count: number;
}

export interface HighlightFacets {
  positions: readonly string[];
  gradYears: readonly string[];
  sources: readonly HighlightSourceOption[];
  /**
   * Hashtags actually observed on the source posts. Empty when no curated
   * source carries one, so the control is not rendered as a dead filter.
   */
  hashtags: readonly string[];
}

export function buildHighlightFacets(
  entries: readonly CuratedHighlight[],
): HighlightFacets {
  const positions = new Set<string>();
  const gradYears = new Set<string>();
  const hashtags = new Set<string>();
  const providerCounts = new Map<HighlightProvider, number>();

  for (const entry of entries) {
    for (const position of entry.positions) positions.add(position);
    if (entry.gradYear !== null) gradYears.add(String(entry.gradYear));
    for (const tag of entry.sourceObservedHashtags) hashtags.add(tag);
    providerCounts.set(entry.provider, (providerCounts.get(entry.provider) ?? 0) + 1);
  }

  const sources: HighlightSourceOption[] = [
    { value: ALL_SOURCES, label: "All sources", count: entries.length },
  ];
  for (const [provider, count] of [...providerCounts].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    sources.push({
      value: provider,
      label: HIGHLIGHT_PROVIDER_LABELS[provider],
      count,
    });
  }

  return {
    positions: [...positions].sort((a, b) => a.localeCompare(b)),
    gradYears: [...gradYears].sort(),
    sources,
    hashtags: [...hashtags].sort((a, b) => a.localeCompare(b)),
  };
}

function searchableText(entry: CuratedHighlight): string {
  return [
    entry.title,
    entry.athleteName ?? "",
    entry.school ?? "",
    entry.city ?? "",
    entry.state ?? "",
    entry.filmSeasonLabel ?? "",
    entry.gradYear === null ? "" : String(entry.gradYear),
    ...entry.positions,
    ...entry.sourceObservedHashtags,
    ...entry.editorialSkillTags,
  ]
    .join(" ")
    .toLowerCase();
}

/** Newest film first; entries with no publish date sort last. */
function byNewestPublished(a: CuratedHighlight, b: CuratedHighlight): number {
  if (a.publishedAt === b.publishedAt) return a.id.localeCompare(b.id);
  if (a.publishedAt === null) return 1;
  if (b.publishedAt === null) return -1;
  return b.publishedAt.localeCompare(a.publishedAt);
}

export function filterHighlights(
  entries: readonly CuratedHighlight[],
  state: HighlightFilterState,
): readonly CuratedHighlight[] {
  const query = state.query.trim().toLowerCase();

  return entries
    .filter((entry) => {
      if (state.position && !entry.positions.includes(state.position)) return false;
      if (state.gradYear && String(entry.gradYear ?? "") !== state.gradYear) return false;
      if (
        state.source &&
        state.source !== ALL_SOURCES &&
        entry.provider !== state.source
      ) {
        return false;
      }
      if (state.hashtag && !entry.sourceObservedHashtags.includes(state.hashtag)) {
        return false;
      }
      if (query && !searchableText(entry).includes(query)) return false;
      return true;
    })
    .slice()
    .sort(byNewestPublished);
}

/**
 * Build a library URL that keeps the current filters.
 *
 * `hash` targets the player heading, so selecting a reel scrolls and moves
 * focus to the film instead of reloading at the top of the catalog.
 */
export function highlightLibraryHref(
  state: HighlightFilterState,
  options?: { clipId?: string | null; hash?: string },
): string {
  const params = new URLSearchParams();
  if (state.query) params.set("q", state.query);
  if (state.position) params.set("position", state.position);
  if (state.gradYear) params.set("class", state.gradYear);
  if (state.source && state.source !== ALL_SOURCES) params.set("source", state.source);
  if (state.hashtag) params.set("tag", state.hashtag);
  const clipId = options?.clipId?.trim();
  if (clipId) params.set("clip", clipId);
  const qs = params.toString();
  const hash = options?.hash?.trim();
  return [
    HIGHLIGHT_LIBRARY_PATH,
    qs ? `?${qs}` : "",
    hash ? `#${hash}` : "",
  ].join("");
}

/**
 * Validation issues for the shipped catalog. A test fails the build on any
 * issue; nothing renders an invalid entry at request time.
 */
export function highlightCatalogIssues(now?: Date): string[] {
  return validateCuratedCatalog(CATALOG, now);
}

export function highlightLocationLabel(entry: CuratedHighlight): string | null {
  const parts = [entry.city, entry.state].filter(Boolean);
  if (parts.length === 0) return null;
  return parts.join(", ");
}
