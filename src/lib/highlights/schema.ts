/**
 * Shape and honesty rules for a curated highlight entry.
 *
 * The library shows public film from other people's accounts, so every field
 * is either read off the source itself or marked as editorial. The validator
 * below is the enforcement point: it refuses stored HTML, refuses direct media
 * URLs, refuses a ranking claim without a named source and date, and refuses a
 * hashtag being dressed up as an achievement.
 */

import {
  parseHighlightSourceUrl,
  type HighlightProvider,
  type HighlightSourceRef,
} from "./source-url";

/**
 * Where the film comes from. `athlete_houze_film` is reserved for film an
 * athlete uploads to their own Athlete Houze record later; no curated entry
 * uses it today, and it is the discriminator that keeps owned film from being
 * mixed into the public catalog by accident.
 */
export type HighlightOrigin = "public_source" | "athlete_houze_film";

/** `link_only` never renders a player, only the source link. */
export type HighlightEmbedMode = "official_embed" | "link_only";

/**
 * `retired` keeps a removed clip's id reserved so a stale deep link resolves
 * to an honest "no longer available" instead of silently to another athlete.
 */
export type HighlightEditorialStatus = "published" | "hidden" | "retired";

/** How the athlete identity attached to a clip was established. */
export type HighlightIdentityConfidence =
  | "source_page_metadata"
  | "source_account_self_reported"
  | "unstated";

export interface HighlightRanking {
  /** Named publisher. A ranking with no publisher is not a ranking. */
  source: string;
  /** ISO date the ranking was read. */
  asOf: string;
  label: string;
  /** Where the ranking can be checked. */
  url: string | null;
}

export interface CuratedHighlight {
  /** Stable, URL-safe id. Never reused for a different clip. */
  id: string;
  origin: HighlightOrigin;
  /** Only set for `athlete_houze_film`; always null for public sources. */
  ownedAthleteId: string | null;

  provider: HighlightProvider;
  /** Canonical source URL. Must reparse to the ids below. */
  sourceUrl: string;
  /** Provider account that published the clip. */
  providerAccountId: string;
  /** Provider clip id (Hudl reel id, or X status id). */
  providerVideoId: string;

  /** Title as the source states it. Not rewritten. */
  title: string;

  athleteName: string | null;
  identityConfidence: HighlightIdentityConfidence;
  school: string | null;
  city: string | null;
  /** Two-letter US state or DC, as the source states it. */
  state: string | null;
  gradYear: number | null;
  /** Positions exactly as the source lists them. Empty when unlisted. */
  positions: readonly string[];

  /** ISO date the source published the clip. */
  publishedAt: string | null;
  /** Season the film covers, only when the source names it. */
  filmSeasonLabel: string | null;
  durationSeconds: number | null;

  /** Hashtags observed on the source post itself. Never inferred. */
  sourceObservedHashtags: readonly string[];
  /** Athlete Houze editorial tags, kept separate from source hashtags. */
  editorialSkillTags: readonly string[];

  attributionLabel: string;
  attributionUrl: string | null;

  embedMode: HighlightEmbedMode;
  /** ISO date this entry was last confirmed reachable. */
  checkedAt: string;
  editorialStatus: HighlightEditorialStatus;
  /** Null unless a named publisher and date exist. */
  ranking: HighlightRanking | null;
  /** Plain sentence describing how this entry was verified. */
  provenanceNote: string;
}

export interface CuratedHighlightCatalog {
  version: number;
  /** ISO date of the last curation pass over the whole file. */
  revisedOn: string;
  entries: readonly CuratedHighlight[];
}

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HASHTAG_RE = /^#[A-Za-z0-9_]{1,60}$/;
const STATE_RE = /^[A-Z]{2}$/;
const POSITION_RE = /^[A-Za-z0-9/ .'-]{1,24}$/;

/** Markup must never be stored; provider embeds are constructed, not saved. */
const MARKUP_RE = /[<>]/;

/**
 * Direct media and player-asset URLs. The library links and embeds through the
 * provider's own player, so a stream, an MP4, or a rotating media host in any
 * field means the entry was built by scraping.
 */
const DIRECT_MEDIA_RE =
  /(\.mp4|\.m3u8|\.mpd|\.webm|\.mov|\.ts\?|video\.twimg\.com|pic\.twitter\.com|\/\/v[a-z]\.hudl\.com)/i;

/**
 * Claims that need a named ranking source. Applied to editorial fields only —
 * a source's own title is quoted verbatim and is presented as the source's
 * words, not as an Athlete Houze assessment.
 */
const RANKING_CLAIM_RE =
  /(top\s*\d+|top recruit|blue ?chip|[3-5][\s-]?star|five[\s-]?star|four[\s-]?star|#\s?1 recruit|best in (?:the )?(?:state|country|nation))/i;

/**
 * Claims a hashtag can never establish. A hashtag is an author's label, so it
 * is never allowed to become an offer, a commitment, or a ranking.
 */
const UNEARNED_STATUS_RE =
  /(committed|commitment|offered|offer from|scholarship|verbal|signed with|d1 offer)/i;

function isIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}

function editorialText(entry: CuratedHighlight): string {
  return [
    entry.provenanceNote,
    ...entry.editorialSkillTags,
    entry.attributionLabel,
    entry.ranking?.label ?? "",
  ].join(" | ");
}

function allTextFields(entry: CuratedHighlight): string[] {
  return [
    entry.id,
    entry.sourceUrl,
    entry.providerAccountId,
    entry.providerVideoId,
    entry.title,
    entry.athleteName ?? "",
    entry.school ?? "",
    entry.city ?? "",
    entry.state ?? "",
    entry.filmSeasonLabel ?? "",
    entry.attributionLabel,
    entry.attributionUrl ?? "",
    entry.provenanceNote,
    ...entry.positions,
    ...entry.sourceObservedHashtags,
    ...entry.editorialSkillTags,
    entry.ranking?.source ?? "",
    entry.ranking?.label ?? "",
    entry.ranking?.url ?? "",
  ];
}

/**
 * Validate one entry. Returns a list of plain-language problems; an empty list
 * means the entry is safe to publish.
 *
 * `now` is injectable so the check for future-dated verification is
 * deterministic in tests.
 */
export function validateCuratedHighlight(
  entry: CuratedHighlight,
  now: Date = new Date(),
): string[] {
  const issues: string[] = [];
  const label = entry.id || "(missing id)";

  if (!ID_RE.test(entry.id)) {
    issues.push(`${label}: id must be a lowercase hyphenated slug.`);
  }

  const parsed = parseHighlightSourceUrl(entry.sourceUrl);
  let ref: HighlightSourceRef | null = null;
  if (!parsed.ok) {
    issues.push(
      `${label}: sourceUrl rejected by the source parser (${parsed.reason}: ${parsed.detail}).`,
    );
  } else {
    ref = parsed.ref;
    if (ref.provider !== entry.provider) {
      issues.push(
        `${label}: provider is "${entry.provider}" but sourceUrl is a ${ref.provider} URL.`,
      );
    }
    if (ref.canonicalUrl !== entry.sourceUrl) {
      issues.push(
        `${label}: sourceUrl is not canonical; expected ${ref.canonicalUrl}.`,
      );
    }
    if (ref.accountId !== entry.providerAccountId) {
      issues.push(`${label}: providerAccountId does not match sourceUrl.`);
    }
    if (ref.videoId !== entry.providerVideoId) {
      issues.push(`${label}: providerVideoId does not match sourceUrl.`);
    }
  }

  if (entry.origin === "public_source" && entry.ownedAthleteId !== null) {
    issues.push(`${label}: a public-source entry must not reference an owned athlete.`);
  }
  if (entry.origin === "athlete_houze_film" && !entry.ownedAthleteId) {
    issues.push(`${label}: owned film must reference the athlete record it belongs to.`);
  }

  if (!entry.title.trim()) {
    issues.push(`${label}: title is required.`);
  }
  if (!entry.attributionLabel.trim()) {
    issues.push(`${label}: attribution is required for third-party film.`);
  }
  if (!entry.provenanceNote.trim()) {
    issues.push(`${label}: provenanceNote must say how this entry was verified.`);
  }

  if (!isIsoDate(entry.checkedAt)) {
    issues.push(`${label}: checkedAt must be an ISO date (YYYY-MM-DD).`);
  } else if (new Date(`${entry.checkedAt}T00:00:00Z`).getTime() > now.getTime()) {
    issues.push(`${label}: checkedAt is in the future.`);
  }

  if (entry.publishedAt !== null && !isIsoDate(entry.publishedAt)) {
    issues.push(`${label}: publishedAt must be an ISO date or null.`);
  }

  if (entry.state !== null && !STATE_RE.test(entry.state)) {
    issues.push(`${label}: state must be a two-letter code or null.`);
  }
  if (
    entry.gradYear !== null &&
    (!Number.isInteger(entry.gradYear) || entry.gradYear < 2000 || entry.gradYear > 2100)
  ) {
    issues.push(`${label}: gradYear must be a plausible year or null.`);
  }
  if (
    entry.durationSeconds !== null &&
    (!Number.isInteger(entry.durationSeconds) || entry.durationSeconds <= 0)
  ) {
    issues.push(`${label}: durationSeconds must be a positive integer or null.`);
  }

  for (const position of entry.positions) {
    if (!POSITION_RE.test(position)) {
      issues.push(`${label}: position "${position}" has unexpected characters.`);
    }
  }
  for (const tag of entry.sourceObservedHashtags) {
    if (!HASHTAG_RE.test(tag)) {
      issues.push(`${label}: hashtag "${tag}" is not a plain #tag.`);
    }
    if (UNEARNED_STATUS_RE.test(tag)) {
      issues.push(
        `${label}: hashtag "${tag}" implies an offer, commitment, or ranking, which a hashtag cannot establish.`,
      );
    }
  }

  if (entry.athleteName && entry.identityConfidence === "unstated") {
    issues.push(
      `${label}: an athlete name needs an identity source, not "unstated".`,
    );
  }

  if (entry.ranking) {
    if (!entry.ranking.source.trim()) {
      issues.push(`${label}: a ranking needs a named publisher.`);
    }
    if (!isIsoDate(entry.ranking.asOf)) {
      issues.push(`${label}: a ranking needs the ISO date it was read.`);
    }
  } else if (RANKING_CLAIM_RE.test(editorialText(entry))) {
    issues.push(
      `${label}: editorial text makes a ranking claim with no named ranking source.`,
    );
  }

  if (UNEARNED_STATUS_RE.test(editorialText(entry))) {
    issues.push(
      `${label}: editorial text claims an offer, commitment, or signing that this catalog cannot verify.`,
    );
  }

  if (entry.embedMode === "official_embed" && ref?.provider === "hudl" && !ref.embedUrl) {
    issues.push(`${label}: embed mode requires a provider embed reference.`);
  }

  for (const value of allTextFields(entry)) {
    if (MARKUP_RE.test(value)) {
      issues.push(`${label}: entries must not store markup ("${value}").`);
      break;
    }
  }
  for (const value of allTextFields(entry)) {
    if (DIRECT_MEDIA_RE.test(value)) {
      issues.push(
        `${label}: entries must not store direct media URLs ("${value}"); the provider player is used instead.`,
      );
      break;
    }
  }

  return issues;
}

/** Validate the whole catalog, including id uniqueness and source uniqueness. */
export function validateCuratedCatalog(
  catalog: CuratedHighlightCatalog,
  now: Date = new Date(),
): string[] {
  const issues: string[] = [];

  if (!Number.isInteger(catalog.version) || catalog.version < 1) {
    issues.push("catalog: version must be a positive integer.");
  }
  if (!isIsoDate(catalog.revisedOn)) {
    issues.push("catalog: revisedOn must be an ISO date.");
  }

  const seenIds = new Set<string>();
  const seenSources = new Set<string>();
  for (const entry of catalog.entries) {
    if (seenIds.has(entry.id)) issues.push(`catalog: duplicate id "${entry.id}".`);
    seenIds.add(entry.id);
    if (seenSources.has(entry.sourceUrl)) {
      issues.push(`catalog: duplicate source URL "${entry.sourceUrl}".`);
    }
    seenSources.add(entry.sourceUrl);
    issues.push(...validateCuratedHighlight(entry, now));
  }

  return issues;
}

/**
 * The badge a clip is allowed to carry. Without a named ranking source and
 * date there is no ranking claim to make, so the clip is an editorial pick and
 * says only that: featured film, never "top recruit".
 */
export function highlightFeatureLabel(entry: CuratedHighlight): string {
  if (!entry.ranking) return "Featured film";
  return `${entry.ranking.label} — ${entry.ranking.source}, ${entry.ranking.asOf}`;
}

export function formatHighlightDuration(seconds: number | null): string | null {
  if (seconds === null) return null;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
}
