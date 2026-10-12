/**
 * Parse an athlete-pasted Hudl film link or SportsRecruits profile link.
 *
 * The URL is broken into parts, each part is checked, and the URL we store is
 * rebuilt from those parts. Query strings and fragments are discarded, so a
 * `?redirect=` payload cannot survive. This module never requests the URL.
 *
 * Hudl video pages reuse `parseHighlightSourceUrl`. An embed URL the athlete
 * copied is accepted here and stored as the same canonical video URL. The
 * highlight catalog still rejects an embed URL as a catalog source.
 *
 * SportsRecruits' own recruiting guide describes a public profile as
 * `sportsrecruits.com/athlete/{name}` (example: spencer_riley). Their privacy
 * article says a logged-out visitor sees a protected profile. Matching that
 * path does not read the profile.
 */

import {
  HUDL_PERMITTED_HOSTS,
  parseHighlightSourceUrl,
} from "@/lib/highlights/source-url";

export const SPORTSRECRUITS_PERMITTED_HOSTS: readonly string[] = [
  "sportsrecruits.com",
  "www.sportsrecruits.com",
];

const SPORTSRECRUITS_SLUG_RE = /^[a-z0-9][a-z0-9_]{1,63}$/;

/** Path segments that are site surfaces, not an athlete's profile slug. */
const SPORTSRECRUITS_RESERVED_SLUGS = new Set([
  "about",
  "account",
  "admin",
  "api",
  "app",
  "athlete",
  "athletes",
  "billing",
  "blog",
  "demo",
  "help",
  "login",
  "mail",
  "messages",
  "messaging",
  "null",
  "pricing",
  "privacy",
  "profile",
  "search",
  "settings",
  "signin",
  "signup",
  "support",
  "terms",
  "undefined",
  "www",
]);

const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export type PortfolioUrlRejection =
  | "not_a_url"
  | "scheme_not_https"
  | "credentials_in_url"
  | "explicit_port"
  | "host_is_address"
  | "host_not_permitted"
  | "path_not_permitted"
  | "id_not_permitted";

export interface ParsedPortfolioLink {
  provider: "hudl" | "sportsrecruits";
  accountId: string;
  videoId: string | null;
  canonicalUrl: string;
  embedUrl: string | null;
}

export type ParsedPortfolioUrl =
  | { ok: true; link: ParsedPortfolioLink }
  | { ok: false; reason: PortfolioUrlRejection; detail: string };

function reject(
  reason: PortfolioUrlRejection,
  detail: string,
): { ok: false; reason: PortfolioUrlRejection; detail: string } {
  return { ok: false, reason, detail };
}

function pathSegments(pathname: string): string[] {
  return pathname.split("/").filter((segment) => segment.length > 0);
}

function openHttpsUrl(raw: string):
  | { ok: true; url: URL }
  | { ok: false; reason: PortfolioUrlRejection; detail: string } {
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
  if (
    IPV4_RE.test(host) ||
    host.startsWith("[") ||
    host.includes(":") ||
    host === "localhost"
  ) {
    return reject("host_is_address", host);
  }
  return { ok: true, url };
}

function parseHudlFilm(url: URL): ParsedPortfolioUrl {
  const segments = pathSegments(url.pathname);
  const videoSegments =
    segments[0] === "embed" && segments[1] === "video"
      ? segments.slice(1)
      : segments;
  if (
    videoSegments.length !== 4 ||
    videoSegments[0] !== "video" ||
    videoSegments[1] !== "3"
  ) {
    return reject("path_not_permitted", url.pathname);
  }
  const rebuilt = `https://www.hudl.com/video/3/${videoSegments[2]}/${videoSegments[3]}`;
  const parsed = parseHighlightSourceUrl(rebuilt);
  if (!parsed.ok) return reject(parsed.reason, parsed.detail);
  if (parsed.ref.provider !== "hudl" || !parsed.ref.embedUrl) {
    return reject("path_not_permitted", url.pathname);
  }
  return {
    ok: true,
    link: {
      provider: "hudl",
      accountId: parsed.ref.accountId,
      videoId: parsed.ref.videoId,
      canonicalUrl: parsed.ref.canonicalUrl,
      embedUrl: parsed.ref.embedUrl,
    },
  };
}

function parseSportsRecruitsProfile(url: URL): ParsedPortfolioUrl {
  const segments = pathSegments(url.pathname);
  if (segments.length !== 2 || segments[0] !== "athlete") {
    return reject("path_not_permitted", url.pathname);
  }
  const slug = segments[1]!.toLowerCase();
  if (
    !SPORTSRECRUITS_SLUG_RE.test(slug) ||
    SPORTSRECRUITS_RESERVED_SLUGS.has(slug)
  ) {
    return reject("id_not_permitted", slug);
  }
  return {
    ok: true,
    link: {
      provider: "sportsrecruits",
      accountId: slug,
      videoId: null,
      canonicalUrl: `https://sportsrecruits.com/athlete/${slug}`,
      embedUrl: null,
    },
  };
}

/**
 * Parse one athlete-pasted portfolio URL.
 *
 * Official hosts are exact. `hudl.com.example` and `help.sportsrecruits.com`
 * are rejected. Nothing is fetched, and the returned URL has no query.
 */
export function parsePortfolioUrl(raw: string): ParsedPortfolioUrl {
  const opened = openHttpsUrl(raw);
  if (!opened.ok) return opened;
  const host = opened.url.hostname.toLowerCase();
  if (HUDL_PERMITTED_HOSTS.includes(host)) return parseHudlFilm(opened.url);
  if (SPORTSRECRUITS_PERMITTED_HOSTS.includes(host)) {
    return parseSportsRecruitsProfile(opened.url);
  }
  return reject("host_not_permitted", host);
}
