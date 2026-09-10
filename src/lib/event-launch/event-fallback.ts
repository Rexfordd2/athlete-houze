/**
 * September 12 event demonstration fallback.
 *
 * This is the public, already-deployed path the owner should use when the
 * authenticated dashboard journey is not proven. It is not GameSpeed, Ledger,
 * or a live production integration. Copy here is the contract for labels.
 */

export const EVENT_PRODUCTION_ORIGIN = "https://athletehouze.com" as const;
export const EVENT_FALLBACK_LABEL =
  "Event demonstration fallback — not a live GameSpeed or Ledger connection" as const;
export const SYNTHETIC_DEMO_ACCOUNT_LABEL =
  "Synthetic demonstration account — not a real athlete" as const;

export const EVENT_FALLBACK_ROUTES = [
  {
    href: "/opportunity-scan",
    title: "Athlete Opportunity Scan",
    purpose:
      "Public 3–5 minute recruiting scan. Session-only until the athlete saves after sign-in and consent.",
  },
  {
    href: "/experience",
    title: "Session Command Center",
    purpose:
      "Browser-session Graph / Passport / next-action illustration. Demonstration fixtures are labeled Demo.",
  },
  {
    href: "/football",
    title: "Football recruiting game plan",
    purpose: "Public lead magnet. Does not require GameSpeed or Ledger.",
  },
  {
    href: "/portfolio-preview",
    title: "Portfolio Preview",
    purpose:
      "Session portfolio with Demo and Not connected labels. Not a saved athlete profile.",
  },
  {
    href: "/proof-sprint",
    title: "Proof Sprint",
    purpose:
      "Manual fulfillment only. Checkout remains disabled. Not an event payment flow.",
  },
] as const;

export const UNFINISHED_INTEGRATIONS = [
  {
    name: "GameSpeed",
    liveStatus: "Disabled / not Connected on production",
    requiredForConnected:
      "Scoped ingest credentials, consented account binding, and a persisted owned round on the bound athlete",
  },
  {
    name: "Athlete Ledger / NIL Roster",
    liveStatus: "Not Connected on production",
    requiredForConnected:
      "Migration 0033 applied, consented production pairing of an owned Ledger account, and a persisted production delivery that is not canary-only",
  },
] as const;

export function eventFallbackDisclaimer(): string {
  return [
    EVENT_FALLBACK_LABEL + ".",
    SYNTHETIC_DEMO_ACCOUNT_LABEL + ".",
    "GameSpeed is not Connected.",
    "Athlete Ledger is not Connected.",
    "This path does not promise recruiting, scholarship, or NIL outcomes.",
  ].join(" ");
}

export function isLiveIntegrationClaim(text: string): boolean {
  const denied = /\b(gamespeed|ledger|nil roster)\b.{0,40}\b(not connected|disabled)\b/i.test(
    text,
  );
  if (denied) return false;
  return /\b(gamespeed|ledger|nil roster)\b.{0,40}\b(connected|live integration|synced)\b/i.test(
    text,
  );
}
