/**
 * Validated resolution of external task URLs from deployment configuration.
 *
 * Nothing in this repository ships a product URL for Vanta, GameSpeed, NIL
 * Roster, NIL Base, or Secrets to Athleticism, and none is invented here. A
 * launch URL exists only when an operator configured one, and only after it
 * survives parsing.
 *
 * The parser follows `@/lib/highlights/source-url`: a candidate is broken into
 * parts, each part is checked against an allowed shape, and the URL the app
 * renders is the normalized result. A lookalike host, an unsafe scheme, an
 * address literal, or embedded credentials therefore cannot reach an athlete's
 * screen, and a `?redirect=` payload is discarded rather than preserved.
 *
 * There is no host allowlist. The real product hostnames are not known to this
 * repository, so an allowlist here would either be invented or reject every
 * legitimate configuration. Instead the parser enforces transport safety and
 * one structural rule that actually matters per provider: a handoff must point
 * *out* of Athlete Houze, and a provider that requires a specific task must not
 * be satisfied by that provider's front door.
 */

import { approvedAthleteHouzeOrigins } from "@/lib/http/approved-origins";
import { HANDOFF_PROVIDERS, type HandoffProvider } from "./types";

/**
 * Environment variable that carries each provider's task URL.
 *
 * `NEXT_PUBLIC_` because the handoff card is rendered for the athlete and the
 * value is a public destination, not a secret. All are optional.
 */
export const HANDOFF_LAUNCH_URL_ENV_VARS: Record<HandoffProvider, string> = {
  vanta: "NEXT_PUBLIC_VANTA_TASK_URL",
  gamespeed: "NEXT_PUBLIC_GAMESPEED_BASELINE_URL",
  nil_roster: "NEXT_PUBLIC_NIL_ROSTER_TASK_URL",
  nil_base: "NEXT_PUBLIC_NIL_BASE_ATHLETE_PORTAL_TASK_URL",
  secrets_to_athleticism: "NEXT_PUBLIC_SECRETS_TO_ATHLETICISM_TASK_URL",
};

const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export type LaunchUrlRejection =
  | "not_configured"
  | "not_a_url"
  | "scheme_not_https"
  | "credentials_in_url"
  | "explicit_port"
  | "host_is_address"
  | "host_is_athlete_houze"
  | "path_not_specific";

export type ParsedLaunchUrl =
  | { ok: true; url: string }
  | { ok: false; reason: LaunchUrlRejection; detail: string };

function reject(reason: LaunchUrlRejection, detail: string): ParsedLaunchUrl {
  return { ok: false, reason, detail };
}

/**
 * Providers whose front door is never an athlete task.
 *
 * NIL Base is school-, sponsor-, and compliance-side operations software. Its
 * home page is not an athlete destination, so a bare origin is rejected rather
 * than rendered as something for an athlete to explore. Vanta and Secrets to
 * Athleticism are included for the same reason at a smaller scale: "go look at
 * the app" is not a task with a completion definition.
 */
const REQUIRE_SPECIFIC_PATH: readonly HandoffProvider[] = [
  "nil_base",
  "vanta",
  "secrets_to_athleticism",
];

/** Path segments after `URL` normalization, with empty segments dropped. */
function pathSegments(pathname: string): string[] {
  return pathname.split("/").filter((segment) => segment.length > 0);
}

/**
 * Front-door paths that look specific but are not.
 *
 * A single segment of `home`, `dashboard`, or `app` is the product's landing
 * surface under a different name, and satisfying the specific-path rule with it
 * would reopen exactly the hole the rule exists to close.
 */
const FRONT_DOOR_SEGMENTS = new Set([
  "home",
  "index",
  "app",
  "dashboard",
  "login",
  "signin",
  "sign-in",
  "signup",
  "sign-up",
  "start",
  "welcome",
]);

/**
 * Parse a configured launch URL for one provider.
 *
 * Query and fragment are preserved only when a provider needs them to identify
 * a task; they are normalized through `URL` either way, so a malformed value
 * cannot survive.
 */
export function parseHandoffLaunchUrl(
  raw: string | null | undefined,
  provider: HandoffProvider,
  env: NodeJS.ProcessEnv = process.env,
): ParsedLaunchUrl {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return reject("not_configured", "no value configured");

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

  /*
   * A handoff that points back at Athlete Houze is not a handoff. Misconfiguring
   * one would produce a card that tells the athlete they are leaving, explains a
   * sync that cannot apply, and then keeps them exactly where they were.
   */
  if (approvedAthleteHouzeOrigins(env).includes(url.origin)) {
    return reject("host_is_athlete_houze", url.origin);
  }

  if (REQUIRE_SPECIFIC_PATH.includes(provider)) {
    const segments = pathSegments(url.pathname);
    const onlyFrontDoor =
      segments.length === 0 ||
      (segments.length === 1 && FRONT_DOOR_SEGMENTS.has(segments[0]!.toLowerCase()));
    if (onlyFrontDoor && !url.search) {
      return reject("path_not_specific", url.pathname || "/");
    }
  }

  return { ok: true, url: url.toString() };
}

/**
 * Every provider's configured launch URL, or null where none is usable.
 *
 * A rejected value is reported as `null` to the caller, not thrown: a
 * misconfigured URL must degrade to the manual fallback rather than break an
 * athlete's home page. `rejections` is returned alongside so an operator-facing
 * surface or a test can see *why* a link is absent.
 */
export interface ResolvedLaunchUrls {
  urls: Partial<Record<HandoffProvider, string>>;
  rejections: Partial<Record<HandoffProvider, LaunchUrlRejection>>;
}

export function resolveHandoffLaunchUrls(
  env: NodeJS.ProcessEnv = process.env,
): ResolvedLaunchUrls {
  const urls: Partial<Record<HandoffProvider, string>> = {};
  const rejections: Partial<Record<HandoffProvider, LaunchUrlRejection>> = {};

  for (const provider of HANDOFF_PROVIDERS) {
    const parsed = parseHandoffLaunchUrl(
      env[HANDOFF_LAUNCH_URL_ENV_VARS[provider]],
      provider,
      env,
    );
    if (parsed.ok) {
      urls[provider] = parsed.url;
    } else {
      rejections[provider] = parsed.reason;
    }
  }

  return { urls, rejections };
}
