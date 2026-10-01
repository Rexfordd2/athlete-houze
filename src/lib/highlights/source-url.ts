/**
 * Validated parsing for the only two highlight sources the library accepts.
 *
 * Nothing in the library is built from a URL string. A candidate URL is parsed
 * down to its identifying parts, each part is checked against an exact allowed
 * shape, and every URL the app later renders is rebuilt from those parts. A
 * lookalike host, an unsafe scheme, an address literal, or a redirect
 * parameter therefore cannot survive parsing, and no provider markup is ever
 * stored as HTML.
 */

export type HighlightProvider = "hudl" | "x";

/** Exact hosts, not suffixes. `hudl.com.example.net` is not `hudl.com`. */
export const HUDL_PERMITTED_HOSTS: readonly string[] = ["www.hudl.com", "hudl.com"];

export const X_PERMITTED_HOSTS: readonly string[] = [
  "x.com",
  "www.x.com",
  "twitter.com",
  "www.twitter.com",
];

/**
 * Hudl highlight reels are served under a numeric container segment. Only the
 * public athlete highlight container is permitted, so a different Hudl surface
 * cannot be embedded through this parser.
 */
const HUDL_REEL_TYPE = "3";

const HUDL_USER_ID_RE = /^[1-9][0-9]{0,11}$/;
const HUDL_VIDEO_ID_RE = /^[0-9a-f]{24}$/;

const X_HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;
const X_STATUS_ID_RE = /^[1-9][0-9]{0,18}$/;

/**
 * X reserves these first path segments for its own surfaces, so they are never
 * an account handle even though they match the handle character rule.
 */
const X_RESERVED_HANDLES = new Set([
  "i",
  "intent",
  "search",
  "hashtag",
  "home",
  "explore",
  "notifications",
  "messages",
  "settings",
  "share",
  "login",
  "signup",
  "compose",
  "about",
  "privacy",
  "tos",
]);

const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export interface HudlSourceRef {
  provider: "hudl";
  /** Hudl account that owns the reel. */
  accountId: string;
  /** Hudl reel id. */
  videoId: string;
  canonicalUrl: string;
  /** Hudl's documented embed player. Hudl publishes no oEmbed endpoint. */
  embedUrl: string;
}

export interface XSourceRef {
  provider: "x";
  /** Author handle, without the leading `@`. */
  accountId: string;
  /** Numeric status id. */
  videoId: string;
  canonicalUrl: string;
  /**
   * X has no static embed document. Its official widget renders from the
   * validated status id, so there is no embed URL to store.
   */
  embedUrl: null;
}

export type HighlightSourceRef = HudlSourceRef | XSourceRef;

export type SourceUrlRejection =
  | "not_a_url"
  | "scheme_not_https"
  | "credentials_in_url"
  | "explicit_port"
  | "host_is_address"
  | "host_not_permitted"
  | "path_not_permitted"
  | "id_not_permitted";

export type ParsedHighlightSource =
  | { ok: true; ref: HighlightSourceRef }
  | { ok: false; reason: SourceUrlRejection; detail: string };

function reject(reason: SourceUrlRejection, detail: string): ParsedHighlightSource {
  return { ok: false, reason, detail };
}

function providerForHost(host: string): HighlightProvider | null {
  if (HUDL_PERMITTED_HOSTS.includes(host)) return "hudl";
  if (X_PERMITTED_HOSTS.includes(host)) return "x";
  return null;
}

/** Path segments after `URL` normalization, with empty segments dropped. */
function pathSegments(pathname: string): string[] {
  return pathname.split("/").filter((segment) => segment.length > 0);
}

function hudlCanonicalUrl(accountId: string, videoId: string): string {
  return `https://www.hudl.com/video/${HUDL_REEL_TYPE}/${accountId}/${videoId}`;
}

function hudlEmbedUrl(accountId: string, videoId: string): string {
  return `https://www.hudl.com/embed/video/${HUDL_REEL_TYPE}/${accountId}/${videoId}`;
}

function xCanonicalUrl(handle: string, statusId: string): string {
  return `https://x.com/${handle}/status/${statusId}`;
}

/**
 * Parse a candidate highlight URL.
 *
 * Query strings and fragments are discarded rather than preserved, so a
 * tracking parameter or a `?redirect=` payload never reaches an embed or a
 * rendered link.
 */
export function parseHighlightSourceUrl(raw: string): ParsedHighlightSource {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return reject("not_a_url", "empty value");

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return reject("not_a_url", "not a parseable absolute URL");
  }

  if (url.protocol !== "https:") {
    return reject("scheme_not_https", `scheme ${url.protocol}`);
  }
  if (url.username || url.password) {
    return reject("credentials_in_url", "embedded credentials");
  }
  if (url.port) {
    return reject("explicit_port", `port ${url.port}`);
  }

  const host = url.hostname.toLowerCase();
  if (IPV4_RE.test(host) || host.startsWith("[") || host === "localhost") {
    return reject("host_is_address", host);
  }

  const provider = providerForHost(host);
  if (!provider) return reject("host_not_permitted", host);

  const segments = pathSegments(url.pathname);

  if (provider === "hudl") {
    if (
      segments.length !== 4 ||
      segments[0] !== "video" ||
      segments[1] !== HUDL_REEL_TYPE
    ) {
      return reject("path_not_permitted", url.pathname);
    }
    const accountId = segments[2]!;
    const videoId = segments[3]!.toLowerCase();
    if (!HUDL_USER_ID_RE.test(accountId) || !HUDL_VIDEO_ID_RE.test(videoId)) {
      return reject("id_not_permitted", `${accountId}/${videoId}`);
    }
    return {
      ok: true,
      ref: {
        provider: "hudl",
        accountId,
        videoId,
        canonicalUrl: hudlCanonicalUrl(accountId, videoId),
        embedUrl: hudlEmbedUrl(accountId, videoId),
      },
    };
  }

  if (segments.length !== 3 || segments[1] !== "status") {
    return reject("path_not_permitted", url.pathname);
  }
  const handle = segments[0]!;
  const statusId = segments[2]!;
  if (
    !X_HANDLE_RE.test(handle) ||
    X_RESERVED_HANDLES.has(handle.toLowerCase()) ||
    !X_STATUS_ID_RE.test(statusId)
  ) {
    return reject("id_not_permitted", `${handle}/${statusId}`);
  }
  return {
    ok: true,
    ref: {
      provider: "x",
      accountId: handle,
      videoId: statusId,
      canonicalUrl: xCanonicalUrl(handle, statusId),
      embedUrl: null,
    },
  };
}

/** Parse or throw. Used by catalog loading, where a bad entry is a defect. */
export function requireHighlightSourceUrl(raw: string): HighlightSourceRef {
  const parsed = parseHighlightSourceUrl(raw);
  if (!parsed.ok) {
    throw new Error(
      `Rejected highlight source URL (${parsed.reason}: ${parsed.detail})`,
    );
  }
  return parsed.ref;
}

/** Public profile link for attribution, rebuilt from validated parts only. */
export function highlightAccountUrl(ref: HighlightSourceRef): string {
  return ref.provider === "hudl"
    ? `https://www.hudl.com/profile/${ref.accountId}`
    : `https://x.com/${ref.accountId}`;
}

export const HIGHLIGHT_PROVIDER_LABELS: Record<HighlightProvider, string> = {
  hudl: "Hudl",
  x: "X",
};
