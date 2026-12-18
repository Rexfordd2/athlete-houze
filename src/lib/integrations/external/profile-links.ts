import { getExternalProvider, type ExternalProviderId } from "./catalog";

/**
 * Profile links and IDs the athlete types in.
 *
 * Houze never fetches these pages (no scraping); it stores a normalized
 * reference so the athlete's profile, coaches the athlete shares with, and
 * Intelligence can point to the right place. Every value is self-reported and
 * unverified until a provider partnership exists.
 */

export type ProfileReference =
  | { ok: true; provider: ExternalProviderId; kind: "profile_link" | "self_reported_id"; value: string; display: string }
  | { ok: false; reason: string };

const MAX_LENGTH = 300;

export function normalizeProfileReference(providerId: string, raw: string): ProfileReference {
  const provider = getExternalProvider(providerId);
  if (!provider) return { ok: false, reason: "Unknown app." };
  const input = raw.trim();
  if (!input || input.length > MAX_LENGTH) return { ok: false, reason: "Enter a link or ID." };

  if (provider.houzePaths.includes("self_reported_id")) {
    const digits = input.replace(/[\s-]/g, "");
    if (!/^\d{8,12}$/.test(digits)) {
      return { ok: false, reason: "An NCAA ID is a number. Check it on your Eligibility Center account." };
    }
    return { ok: true, provider: provider.id, kind: "self_reported_id", value: digits, display: digits };
  }

  if (!provider.houzePaths.includes("profile_link") || !provider.profileLinkHosts) {
    return { ok: false, reason: "This app does not take a profile link." };
  }
  let url: URL;
  try {
    url = new URL(input.startsWith("http") ? input : `https://${input}`);
  } catch {
    return { ok: false, reason: "That is not a web link." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, reason: "That is not a web link." };
  }
  if (url.username || url.password || url.port) {
    return { ok: false, reason: "That is not a public profile link." };
  }
  const host = url.hostname.toLowerCase();
  if (!provider.profileLinkHosts.includes(host)) {
    return { ok: false, reason: `Use a link on ${provider.profileLinkHosts[0]}.` };
  }
  if (url.pathname === "/" || url.pathname === "") {
    return { ok: false, reason: "Use the link to your own profile page." };
  }
  // Drop query and fragment: they can carry share tokens or tracking.
  // One stored form per page, with or without "www.", so two athletes cannot
  // claim the same profile under two spellings.
  const value = `https://www.${host.replace(/^www\./, "")}${url.pathname.replace(/\/+$/, "")}`;
  return { ok: true, provider: provider.id, kind: "profile_link", value, display: value };
}
