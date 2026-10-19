/**
 * Synthetic P3 QA people and the acceptance matrix.
 *
 * These records are not Clerk users and not database rows. Nothing here is
 * Connected, and a blocked journey is not a pass.
 */
import { CUSTOMER_SPORT_CODES } from "@/lib/athlete-houze/customer-sports";

export const P3_QA_SPORTS = [
  "football",
  "basketball",
  "volleyball",
  "soccer",
  "track-and-field",
] as const;

export type P3QaSport = (typeof P3_QA_SPORTS)[number];

export interface P3QaAthleteFixture {
  key: string;
  displayName: string;
  sport: P3QaSport;
  position: string;
  owner: "athlete" | "guardian";
  coachMayRead: boolean;
}

export interface P3QaAccountFixture {
  key: "athlete" | "guardian" | "coach";
  email: string;
  displayName: string;
}

export const P3_QA_ACCOUNTS: readonly P3QaAccountFixture[] = [
  { key: "athlete", email: "qa-athlete@example.test", displayName: "QA Athlete Lane" },
  { key: "guardian", email: "qa-guardian@example.test", displayName: "QA Guardian Lane" },
  { key: "coach", email: "qa-coach@example.test", displayName: "QA Coach Lane" },
];

export const P3_QA_ATHLETES: readonly P3QaAthleteFixture[] = [
  {
    key: "football",
    displayName: "QA Football Lane",
    sport: "football",
    position: "WR",
    owner: "athlete",
    coachMayRead: true,
  },
  {
    key: "soccer",
    displayName: "QA Soccer Lane",
    sport: "soccer",
    position: "MID",
    owner: "athlete",
    coachMayRead: false,
  },
  {
    key: "track",
    displayName: "QA Track Lane",
    sport: "track-and-field",
    position: "SPRINT",
    owner: "athlete",
    coachMayRead: false,
  },
  {
    key: "basketball",
    displayName: "QA Basketball Lane",
    sport: "basketball",
    position: "PG",
    owner: "guardian",
    coachMayRead: false,
  },
  {
    key: "volleyball",
    displayName: "QA Volleyball Lane",
    sport: "volleyball",
    position: "SETTER",
    owner: "guardian",
    coachMayRead: false,
  },
];

export type P3QaJourneyStatus = "passed" | "failed" | "blocked" | "skipped";

export interface P3QaJourney {
  id: string;
  title: string;
  route: string;
  accounts: readonly P3QaAccountFixture["key"][];
}

export const P3_QA_JOURNEYS: readonly P3QaJourney[] = [
  { id: "new-athlete-setup", title: "New athlete setup", route: "/dashboard/setup", accounts: ["athlete"] },
  { id: "returning-session", title: "Returning athlete session", route: "/dashboard", accounts: ["athlete"] },
  { id: "guardian-two-athletes", title: "Guardian manages two athletes", route: "/dashboard", accounts: ["guardian"] },
  { id: "coach-permissions", title: "Authorized coach permissions", route: "/dashboard/support-team", accounts: ["coach", "athlete"] },
  { id: "graph-measurements", title: "Graph measurements and history", route: "/dashboard/athlete-graph", accounts: ["athlete"] },
  { id: "fitmap-save", title: "FitMap save and comparison", route: "/dashboard/recruiting-fitmap", accounts: ["athlete"] },
  { id: "recruiting-board", title: "Recruiting Board create and resume", route: "/dashboard/recruiting-board", accounts: ["athlete"] },
  { id: "message-studio", title: "Message Studio draft and copy", route: "/dashboard/recruiting-board/drafts", accounts: ["athlete"] },
  { id: "autopilot", title: "Autopilot completion", route: "/dashboard/autopilot", accounts: ["athlete"] },
  { id: "consent-revocation", title: "Consent withdrawal and revoked access", route: "/dashboard/support-team", accounts: ["athlete", "coach"] },
  { id: "switch-athletes", title: "Switching athletes", route: "/dashboard", accounts: ["guardian"] },
  { id: "offline-retry", title: "Offline retry", route: "/dashboard/athlete-graph", accounts: ["athlete"] },
  { id: "responsive-navigation", title: "Mobile and desktop navigation", route: "/dashboard", accounts: ["athlete"] },
  { id: "cross-source-intelligence", title: "Cross-source evidence in Intelligence", route: "/dashboard/intelligence", accounts: ["athlete"] },
];

export interface P3QaJourneyResult {
  id: string;
  title: string;
  status: P3QaJourneyStatus;
  reason: string;
}

export type P3QaSenderStatus = "blocked" | "planned";

export interface P3QaSenderCertification {
  source: "gamespeed" | "vanta" | "nil_roster" | "secrets_to_athleticism" | "nil_base";
  status: P3QaSenderStatus;
  connected: false;
  reason: string;
}

const ARCHIVED_HOSTS = [
  "athlete-houze-football-beta-preview.athlete-houze.workers.dev",
  "beta.athletehouze.com",
  "athletehouze.com",
  "www.athletehouze.com",
];

export function p3QaBaseUrlFailure(value: string | undefined): string | null {
  const raw = value?.trim();
  if (!raw) {
    return "PLAYWRIGHT_BASE_URL is not set; the archived football-beta worker is not the acceptance target";
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return "PLAYWRIGHT_BASE_URL could not be parsed";
  }
  const host = url.hostname.toLowerCase();
  if (ARCHIVED_HOSTS.includes(host) || host.includes("athlete-houze-football-beta-preview")) {
    return "acceptance target is the archived football-beta preview or production";
  }
  if (url.protocol !== "https:" && host !== "localhost" && host !== "127.0.0.1") {
    return "acceptance target must be https or a local server";
  }
  return null;
}

function credentialPresent(env: Record<string, string | undefined>, names: readonly string[]): boolean {
  return names.some((name) => Boolean(env[name]?.trim()));
}

/**
 * Reports the matrix without counting a blocked journey as passed.
 * Hosted acceptance has not run until a browser result replaces these rows.
 */
export function reportP3QaJourneys(
  env: Record<string, string | undefined>,
): P3QaJourneyResult[] {
  const baseFailure = p3QaBaseUrlFailure(env.PLAYWRIGHT_BASE_URL);
  const clerkReady =
    credentialPresent(env, ["CLERK_SECRET_KEY"]) &&
    env.CLERK_SECRET_KEY?.trim().startsWith("sk_test_") === true &&
    credentialPresent(env, ["NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "CLERK_PUBLISHABLE_KEY"]) &&
    (env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? env.CLERK_PUBLISHABLE_KEY)?.trim().startsWith("pk_test_") === true;
  const accountsReady =
    credentialPresent(env, ["E2E_USER_A_EMAIL", "CLERK_TEST_USER_A_EMAIL"]) &&
    credentialPresent(env, ["E2E_USER_B_EMAIL", "CLERK_TEST_USER_B_EMAIL"]) &&
    credentialPresent(env, ["E2E_USER_C_EMAIL", "CLERK_TEST_USER_C_EMAIL"]);

  return P3_QA_JOURNEYS.map((journey) => {
    if (baseFailure || !clerkReady || !accountsReady) {
      const reason = [
        baseFailure,
        clerkReady ? null : "development Clerk test keys are not configured",
        accountsReady ? null : "synthetic athlete, guardian, and coach identities are not configured",
      ]
        .filter(Boolean)
        .join("; ");
      return { id: journey.id, title: journey.title, status: "blocked" as const, reason };
    }
    return {
      id: journey.id,
      title: journey.title,
      status: "blocked" as const,
      reason: "browser acceptance has not produced a persisted result for this journey",
    };
  });
}

export function certifyP3QaSenders(
  env: Record<string, string | undefined>,
): P3QaSenderCertification[] {
  const senderReady = (name: string) => Boolean(env[name]?.trim());
  return [
    {
      source: "gamespeed",
      status: "blocked",
      connected: false,
      reason: senderReady("GAMESPEED_QA_SENDER_URL")
        ? "sender URL is present and has not delivered a permitted event in this run"
        : "no nonproduction GameSpeed sender is configured",
    },
    {
      source: "vanta",
      status: "blocked",
      connected: false,
      reason: senderReady("VANTA_QA_SENDER_URL")
        ? "sender URL is present and has not delivered a permitted event in this run"
        : "no nonproduction Vanta sender is configured",
    },
    {
      source: "nil_roster",
      status: "blocked",
      connected: false,
      reason: senderReady("NIL_ROSTER_QA_SENDER_URL")
        ? "sender URL is present and has not delivered a permitted event in this run"
        : "no nonproduction NIL Roster sender is configured",
    },
    {
      source: "secrets_to_athleticism",
      status: "blocked",
      connected: false,
      reason: senderReady("SECRETS_QA_SENDER_URL")
        ? "completion-only sender URL is present and has not completed a handoff in this run"
        : "no nonproduction Secrets completion sender is configured",
    },
    {
      source: "nil_base",
      status: "planned",
      connected: false,
      reason: "NIL Base stays Planned until its approved integration exists",
    },
  ];
}

export function p3QaFixtureSportsAreCatalogSports(): boolean {
  return P3_QA_SPORTS.every((sport) => (CUSTOMER_SPORT_CODES as readonly string[]).includes(sport));
}
