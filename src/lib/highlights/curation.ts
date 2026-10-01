/**
 * Curation-time rules for the Highlight Library.
 *
 * Adding a clip means reading facts off the source and nothing else. This
 * module holds the pure half of that job: it reads a provider verification
 * payload, pulls out only what the payload actually states, builds a draft
 * catalog entry, and counts how much of the library the requested hashtags
 * cover. Fetching lives in `scripts/verify-highlight-sources.ts` so these
 * rules stay testable against captured payloads.
 *
 * Nothing here runs at request time. The shipped catalog is a static file and
 * the library reads it directly.
 */

import {
  validateCuratedHighlight,
  type CuratedHighlight,
  type HighlightIdentityConfidence,
} from "./schema";
import {
  parseHighlightSourceUrl,
  type HighlightSourceRef,
} from "./source-url";

/**
 * The three hashtags the library was asked to cover. Kept here so coverage is
 * reported against a fixed list rather than against whatever happens to be in
 * the catalog.
 */
export const REQUESTED_HASHTAGS: readonly string[] = [
  "#highschoolfootball",
  "#collegerecruit",
  "#d1bound",
];

const HASHTAG_TOKEN_RE = /#[A-Za-z0-9_]{1,60}/g;
const HASHTAG_STRICT_RE = /^#[A-Za-z0-9_]{1,60}$/;

/** Lowercased form used for comparison. Display keeps the posted casing. */
export function hashtagKey(raw: string): string {
  const trimmed = raw.trim();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  return withHash.toLowerCase();
}

/**
 * Hashtags literally present in a post's text, in the order and casing the
 * author used. Duplicates collapse on the lowercased form, because `#D1Bound`
 * and `#d1bound` are the same tag to X.
 */
export function hashtagsFromPostText(text: string): string[] {
  const seen = new Set<string>();
  const found: string[] = [];
  for (const match of text.matchAll(HASHTAG_TOKEN_RE)) {
    const tag = match[0];
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(tag);
  }
  return found;
}

const ENTITY_REPLACEMENTS: Array<[RegExp, string]> = [
  [/&amp;/g, "&"],
  [/&lt;/g, "<"],
  [/&gt;/g, ">"],
  [/&quot;/g, '"'],
  [/&#39;/g, "'"],
  [/&mdash;/g, "—"],
  [/&nbsp;/g, " "],
];

/** oEmbed returns rendered markup; hashtags are read from its visible text. */
export function postTextFromOembedHtml(html: string): string {
  let text = html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, " ");
  for (const [pattern, replacement] of ENTITY_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }
  return text.replace(/[ \t]+/g, " ").trim();
}

export interface XOembedFacts {
  /** Canonical post URL as X reports it. */
  url: string;
  authorName: string;
  authorUrl: string;
  /** Visible post text recovered from the returned markup. */
  postText: string;
  hashtags: readonly string[];
  /**
   * True when the post carries its own attached media. oEmbed shows attached
   * media as a `pic.x.com` / `pic.twitter.com` link but never says whether it
   * is a photo or a video, so this alone does not establish playable film.
   */
  hasAttachedMedia: boolean;
}

export type CurationParse<T> =
  | { ok: true; facts: T }
  | { ok: false; problems: string[] };

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

/**
 * Read X's documented oEmbed response. This is the endpoint that establishes
 * that a post exists and is publicly visible: a protected or deleted post
 * returns an error instead of a payload.
 */
export function parseXOembed(payload: unknown): CurationParse<XOembedFacts> {
  const root = asRecord(payload);
  if (!root) return { ok: false, problems: ["oEmbed response is not an object."] };

  const problems: string[] = [];
  const url = asString(root.url);
  const authorName = asString(root.author_name);
  const authorUrl = asString(root.author_url);
  const html = asString(root.html);
  const providerName = asString(root.provider_name);

  if (!url) problems.push("oEmbed response has no post URL.");
  if (!authorName) problems.push("oEmbed response has no author name.");
  if (!authorUrl) problems.push("oEmbed response has no author URL.");
  if (!html) problems.push("oEmbed response has no rendered markup.");
  if (providerName !== "X" && providerName !== "Twitter") {
    problems.push(`oEmbed provider is "${providerName ?? "missing"}", not X.`);
  }
  if (problems.length > 0) return { ok: false, problems };

  const postText = postTextFromOembedHtml(html!);
  return {
    ok: true,
    facts: {
      url: url!,
      authorName: authorName!,
      authorUrl: authorUrl!,
      postText,
      hashtags: hashtagsFromPostText(postText),
      hasAttachedMedia: /pic\.(?:x|twitter)\.com\//i.test(postText),
    },
  };
}

export interface XSyndicationFacts {
  statusId: string;
  authorName: string;
  handle: string;
  /** ISO date the post was published. */
  publishedAt: string;
  postText: string;
  hashtags: readonly string[];
  mediaTypes: readonly string[];
  /** True only when the post's own attached media is video. */
  hasNativeVideo: boolean;
  /** Rounded from the attached video's own duration. Null when absent. */
  durationSeconds: number | null;
}

/**
 * Read the embed payload X's own widget script requests for a post.
 *
 * oEmbed cannot distinguish a photo from a video and states no duration, so
 * this second read is what proves a post is playable film. It is used only
 * while curating an entry, never at request time, and nothing it returns —
 * least of all a media URL — is stored in the catalog.
 */
export function parseXSyndication(payload: unknown): CurationParse<XSyndicationFacts> {
  const root = asRecord(payload);
  if (!root) return { ok: false, problems: ["Embed payload is not an object."] };

  const problems: string[] = [];
  const statusId = asString(root.id_str);
  const createdAt = asString(root.created_at);
  const user = asRecord(root.user);
  const authorName = user ? asString(user.name) : null;
  const handle = user ? asString(user.screen_name) : null;

  if (!statusId) problems.push("Embed payload has no status id.");
  if (!createdAt) problems.push("Embed payload has no publish timestamp.");
  if (!authorName || !handle) problems.push("Embed payload has no author.");
  if (problems.length > 0) return { ok: false, problems };

  const publishedAt = createdAt!.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) {
    return { ok: false, problems: [`Unreadable publish timestamp "${createdAt}".`] };
  }

  const postText = asString(root.text) ?? "";
  const entities = asRecord(root.entities);
  const rawHashtags = Array.isArray(entities?.hashtags) ? entities!.hashtags : [];
  const hashtags: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawHashtags) {
    const tag = asString(asRecord(raw)?.text);
    if (!tag) continue;
    const key = `#${tag.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hashtags.push(`#${tag}`);
  }

  const details = Array.isArray(root.mediaDetails) ? root.mediaDetails : [];
  const mediaTypes: string[] = [];
  let durationSeconds: number | null = null;
  for (const raw of details) {
    const media = asRecord(raw);
    const type = media ? asString(media.type) : null;
    if (type) mediaTypes.push(type);
    const millis = asRecord(media?.video_info)?.duration_millis;
    if (typeof millis === "number" && millis > 0 && durationSeconds === null) {
      durationSeconds = Math.round(millis / 1000);
    }
  }

  return {
    ok: true,
    facts: {
      statusId: statusId!,
      authorName: authorName!,
      handle: handle!,
      publishedAt,
      postText,
      hashtags,
      mediaTypes,
      hasNativeVideo: mediaTypes.includes("video"),
      durationSeconds,
    },
  };
}

/**
 * Text a human supplied for a title. Provider media shorthand and shortened
 * links are stripped because the catalog validator refuses both, and a post's
 * trailing `https://t.co/…` is not part of its title anyway.
 */
export function tidyCandidateTitle(raw: string): string {
  return raw
    .split(/\r?\n/)[0]!
    .replace(/https?:\/\/\S+/g, "")
    .replace(/pic\.(?:x|twitter)\.com\/\S*/gi, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

export interface CandidateInput {
  /** Slug for the new entry. */
  id: string;
  ref: HighlightSourceRef;
  title: string;
  athleteName: string | null;
  identityConfidence: HighlightIdentityConfidence;
  publishedAt: string | null;
  durationSeconds: number | null;
  /** Exactly the hashtags observed on this post. Never borrowed. */
  sourceObservedHashtags: readonly string[];
  attributionLabel: string;
  attributionUrl: string | null;
  provenanceNote: string;
  checkedAt: string;
  school?: string | null;
  city?: string | null;
  state?: string | null;
  gradYear?: number | null;
  positions?: readonly string[];
  filmSeasonLabel?: string | null;
}

/**
 * Build a draft entry from verified facts. Every field a source did not state
 * stays null or empty; a ranking is never drafted, because a ranking needs a
 * named publisher a provider payload cannot supply.
 */
export function buildCandidateEntry(input: CandidateInput): CuratedHighlight {
  return {
    id: input.id,
    origin: "public_source",
    ownedAthleteId: null,
    provider: input.ref.provider,
    sourceUrl: input.ref.canonicalUrl,
    providerAccountId: input.ref.accountId,
    providerVideoId: input.ref.videoId,
    title: input.title,
    athleteName: input.athleteName,
    identityConfidence: input.identityConfidence,
    school: input.school ?? null,
    city: input.city ?? null,
    state: input.state ?? null,
    gradYear: input.gradYear ?? null,
    positions: input.positions ?? [],
    publishedAt: input.publishedAt,
    filmSeasonLabel: input.filmSeasonLabel ?? null,
    durationSeconds: input.durationSeconds,
    sourceObservedHashtags: input.sourceObservedHashtags,
    editorialSkillTags: [],
    attributionLabel: input.attributionLabel,
    attributionUrl: input.attributionUrl,
    embedMode: "official_embed",
    checkedAt: input.checkedAt,
    editorialStatus: "published",
    ranking: null,
    provenanceNote: input.provenanceNote,
  };
}

/**
 * A candidate URL a curator supplied by hand, checked before anything is
 * fetched. Discovery is a human step; this is the gate that keeps a search
 * result or a mirror page from becoming a catalog entry unexamined.
 */
export function acceptCandidateUrl(
  raw: string,
  existing: readonly CuratedHighlight[],
): CurationParse<HighlightSourceRef> {
  const parsed = parseHighlightSourceUrl(raw);
  if (!parsed.ok) {
    return {
      ok: false,
      problems: [`Not a permitted highlight URL (${parsed.reason}: ${parsed.detail}).`],
    };
  }
  const duplicate = existing.find(
    (entry) => entry.sourceUrl === parsed.ref.canonicalUrl,
  );
  if (duplicate) {
    return {
      ok: false,
      problems: [`Already in the catalog as "${duplicate.id}".`],
    };
  }
  return { ok: true, facts: parsed.ref };
}

/** Problems that would stop a draft entry from being published. */
export function candidateIssues(
  entry: CuratedHighlight,
  observedHashtags: readonly string[],
  now?: Date,
): string[] {
  const issues = validateCuratedHighlight(entry, now);
  for (const tag of entry.sourceObservedHashtags) {
    if (!HASHTAG_STRICT_RE.test(tag)) {
      issues.push(`${entry.id}: hashtag "${tag}" is not a plain #tag.`);
    }
  }
  const observed = new Set(observedHashtags.map(hashtagKey));
  for (const tag of entry.sourceObservedHashtags) {
    if (!observed.has(hashtagKey(tag))) {
      issues.push(
        `${entry.id}: hashtag "${tag}" is not on the source post, so it cannot be recorded.`,
      );
    }
  }
  return issues;
}

export interface HashtagCoverage {
  tag: string;
  /** Published, playable entries whose own post carries this tag. */
  usableVideos: number;
}

export interface HighlightCoverageReport {
  usableVideos: number;
  requested: readonly HashtagCoverage[];
  withAnyObservedHashtag: number;
  /** Entries whose ranking names a publisher and the date it was read. */
  withVerifiedRanking: number;
}

/**
 * What the library actually covers, counted rather than described. Reported so
 * an unranked catalog with no hashtag coverage cannot quietly stand in for the
 * hashtag-sourced, ranking-backed collection that was requested.
 */
export function highlightCoverageReport(
  entries: readonly CuratedHighlight[],
  requested: readonly string[] = REQUESTED_HASHTAGS,
): HighlightCoverageReport {
  const playable = entries.filter(
    (entry) =>
      entry.editorialStatus === "published" && entry.embedMode === "official_embed",
  );

  return {
    usableVideos: playable.length,
    requested: requested.map((tag) => ({
      tag,
      usableVideos: playable.filter((entry) =>
        entry.sourceObservedHashtags.some(
          (observed) => hashtagKey(observed) === hashtagKey(tag),
        ),
      ).length,
    })),
    withAnyObservedHashtag: playable.filter(
      (entry) => entry.sourceObservedHashtags.length > 0,
    ).length,
    withVerifiedRanking: playable.filter(
      (entry) =>
        entry.ranking !== null &&
        entry.ranking.source.trim() !== "" &&
        entry.ranking.asOf.trim() !== "",
    ).length,
  };
}

export function formatCoverageReport(report: HighlightCoverageReport): string {
  const lines = [
    `Usable videos: ${report.usableVideos}`,
    `Entries carrying any observed hashtag: ${report.withAnyObservedHashtag}`,
    `Entries with verified ranking provenance: ${report.withVerifiedRanking}`,
    "Requested hashtag coverage:",
  ];
  for (const coverage of report.requested) {
    lines.push(`  ${coverage.tag}: ${coverage.usableVideos} usable videos`);
  }
  return lines.join("\n");
}
