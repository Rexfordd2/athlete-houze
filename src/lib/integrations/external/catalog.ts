/**
 * Outside sports app catalog.
 *
 * These are third-party products Athlete Houze does not own. Each entry records
 * how data can actually reach Houze today, checked against the provider's own
 * pages in December 2026. It is descriptive, not a grant: a provider listed as
 * OAuth still needs client credentials configured by the operator before any
 * athlete can connect, and partner-only providers need a signed agreement.
 *
 * Rules every entry follows:
 * - No scraping. Providers whose terms forbid harvesting (MaxPreps / CBS) or
 *   that publish no API are reached only through files the athlete or coach
 *   exports themselves, or a profile link / ID the athlete types in.
 * - Self-reported links and IDs are labeled unverified.
 * - Health and recovery data (heart rate, sleep, HRV) is adult-only in this
 *   phase and stored athlete-private.
 */

export const EXTERNAL_PROVIDER_IDS = [
  "hudl",
  "maxpreps",
  "opendorse",
  "ovr",
  "ncaa_eligibility",
  "polar",
  "whoop",
  "oura",
  "google_health",
  "garmin",
  "hawkin_dynamics",
  "vald",
  "motion_1080",
  "strava",
] as const;

export type ExternalProviderId = (typeof EXTERNAL_PROVIDER_IDS)[number];

/** How the provider itself lets outside apps read athlete data. */
export const PROVIDER_ACCESS_MODELS = [
  /** Self-serve OAuth app registration; athletes grant access themselves. */
  "oauth_self_serve",
  /** OAuth, but user caps or a review gate before real use. */
  "oauth_with_review",
  /** Organization admin creates an API token for its own account. */
  "org_api_token",
  /** Data APIs exist but only for paying partners / enterprise deals. */
  "partner_only",
  /** No API; the product lets users export a file. */
  "file_export_only",
  /** No API, no export; the athlete can only type in an ID or link. */
  "none",
] as const;

export type ProviderAccessModel = (typeof PROVIDER_ACCESS_MODELS)[number];

/** What Houze can offer an athlete for this provider in this branch. */
export const HOUZE_CONNECT_PATHS = [
  "oauth_connect",
  "file_import",
  "profile_link",
  "self_reported_id",
] as const;

export type HouzeConnectPath = (typeof HOUZE_CONNECT_PATHS)[number];

export type ExternalProviderDefinition = {
  id: ExternalProviderId;
  name: string;
  category: "film_recruiting" | "stats" | "nil" | "eligibility" | "training_vbt" | "wearable" | "force_testing";
  accessModel: ProviderAccessModel;
  /** Paths implemented in this branch. Empty means listed for planning only. */
  houzePaths: readonly HouzeConnectPath[];
  /** Data Houze would take in, in plain words. */
  data: readonly string[];
  /** Heart rate, sleep, HRV or similar. Adult-only, athlete-private. */
  healthData: boolean;
  /** Where the operator applies for access. Only pages checked on the provider's own site. */
  operatorSignup: string | null;
  /** One-line summary of what stands in the way. */
  accessNote: string;
  /** Hosts accepted for a profile link the athlete pastes. */
  profileLinkHosts?: readonly string[];
  /** Planning flag: do not build until terms change. */
  notPlanned?: boolean;
};

export const EXTERNAL_PROVIDERS: readonly ExternalProviderDefinition[] = [
  {
    id: "hudl",
    name: "Hudl",
    category: "film_recruiting",
    accessModel: "partner_only",
    houzePaths: ["profile_link", "file_import"],
    data: ["highlight / profile link", "season stats from a coach's Hudl stat export"],
    healthData: false,
    operatorSignup: null,
    accessNote:
      "No public athlete API. Hudl's data APIs (StatsBomb, Wyscout) are paid pro data products; school integrations go through Hudl sales. Coaches can export stats to a text file in MaxPreps format for football, basketball, volleyball and lacrosse.",
    profileLinkHosts: ["hudl.com", "www.hudl.com"],
  },
  {
    id: "maxpreps",
    name: "MaxPreps",
    category: "stats",
    accessModel: "none",
    houzePaths: ["profile_link", "file_import"],
    data: ["athlete profile link", "season stats the athlete or coach enters from MaxPreps into a spreadsheet"],
    healthData: false,
    operatorSignup: null,
    accessNote:
      "No public API, and CBS Sports' terms forbid scraping. Stats reach MaxPreps only from coaches and named stat partners. Houze takes a profile link plus a stats spreadsheet; a data partnership needs a conversation with MaxPreps.",
    profileLinkHosts: ["maxpreps.com", "www.maxpreps.com"],
  },
  {
    id: "opendorse",
    name: "Opendorse",
    category: "nil",
    accessModel: "none",
    houzePaths: ["profile_link", "file_import"],
    data: ["profile link", "NIL deal list (brand, type, date, status) the athlete enters"],
    healthData: false,
    operatorSignup: null,
    accessNote:
      "No public developer API or portal; the backend serves Opendorse's own apps. Schools and collectives work with Opendorse through business agreements.",
    profileLinkHosts: ["opendorse.com", "www.opendorse.com"],
  },
  {
    id: "ovr",
    name: "OVR (velocity based training)",
    category: "training_vbt",
    accessModel: "file_export_only",
    houzePaths: ["file_import"],
    data: ["lift sets: exercise, load, reps, mean and peak velocity, power", "jump height"],
    healthData: false,
    operatorSignup: null,
    accessNote:
      "No API. OVR Connect exports an athlete's full history to CSV in one tap, and coaches can export any athlete's history.",
  },
  {
    id: "ncaa_eligibility",
    name: "NCAA Eligibility Center (NCAA ID)",
    category: "eligibility",
    accessModel: "none",
    houzePaths: ["self_reported_id"],
    data: ["the athlete's NCAA ID, self-reported and unverified"],
    healthData: false,
    operatorSignup: null,
    accessNote:
      "No API. NCAA ID lookup is a tool for school compliance staff. Houze stores the ID the athlete types in and marks it unverified.",
  },
  {
    id: "polar",
    name: "Polar",
    category: "wearable",
    accessModel: "oauth_self_serve",
    houzePaths: ["oauth_connect"],
    data: ["training sessions: sport, duration, distance, calories, average and max heart rate, training load"],
    healthData: true,
    operatorSignup: "https://admin.polaraccesslink.com",
    accessNote:
      "Open AccessLink API. Any Polar Flow account can create an OAuth client; use is under Polar's AccessLink license. Only sessions uploaded after the athlete connects, within the last 30 days, are returned.",
  },
  {
    id: "whoop",
    name: "WHOOP",
    category: "wearable",
    accessModel: "oauth_with_review",
    houzePaths: ["oauth_connect"],
    data: ["daily recovery score, resting heart rate, HRV"],
    healthData: true,
    operatorSignup: "https://developer.whoop.com",
    accessNote:
      "OAuth. New apps start in a 10-member sandbox; higher tiers (100, 1,000, 5,000, unlimited) need a manual WHOOP review, which users report can take weeks.",
  },
  {
    id: "oura",
    name: "Oura",
    category: "wearable",
    accessModel: "oauth_self_serve",
    houzePaths: [],
    data: ["daily readiness, sleep, activity, workouts"],
    healthData: true,
    operatorSignup: "https://developer.ouraring.com",
    accessNote:
      "OAuth app in the Oura developer portal. Gen3 rings need an active Oura Membership for any API access. Next to build after Polar and WHOOP.",
  },
  {
    id: "google_health",
    name: "Fitbit / Pixel Watch (Google Health API)",
    category: "wearable",
    accessModel: "oauth_with_review",
    houzePaths: [],
    data: ["activity, heart rate, sleep"],
    healthData: true,
    operatorSignup: "https://developers.google.com/health/about",
    accessNote:
      "Replaced the Fitbit Web API (turned off November 2, 2026). All scopes are Restricted, so Google requires a privacy and security review before launch.",
  },
  {
    id: "garmin",
    name: "Garmin",
    category: "wearable",
    accessModel: "oauth_with_review",
    houzePaths: [],
    data: ["activities, daily health summaries"],
    healthData: true,
    operatorSignup: "https://developer.garmin.com/gc-developer-program/overview",
    accessNote:
      "Connect Developer Program reopened in October 2026 after a pause. Starter tier is push-only with no history and needs a public website and privacy policy; Enterprise terms are case by case.",
  },
  {
    id: "hawkin_dynamics",
    name: "Hawkin Dynamics (force plates)",
    category: "force_testing",
    accessModel: "org_api_token",
    houzePaths: [],
    data: ["jump and force test results"],
    healthData: false,
    operatorSignup: "https://learning.hawkindynamics.com/knowledge/how-to-create-an-api-token",
    accessNote:
      "Organization admins create an API token in their Hawkin account for server-to-server sync. Fits a team or facility connecting its roster, not one athlete.",
  },
  {
    id: "vald",
    name: "VALD (ForceDecks, NordBord)",
    category: "force_testing",
    accessModel: "org_api_token",
    houzePaths: [],
    data: ["force plate and hamstring test results"],
    healthData: false,
    operatorSignup: "https://support.vald.com/hc/en-au/articles/15973572185625-Integrate-your-PMS-AMS-with-VALD-Hub",
    accessNote: "External API for VALD Hub customers. Team or facility level, like Hawkin.",
  },
  {
    id: "motion_1080",
    name: "1080 Motion",
    category: "training_vbt",
    accessModel: "org_api_token",
    houzePaths: [],
    data: ["sprint velocity, power and force profiles"],
    healthData: false,
    operatorSignup: "https://docs.1080motion.com/docs/api",
    accessNote: "Customers generate their own API key. Team or facility level.",
  },
  {
    id: "strava",
    name: "Strava",
    category: "wearable",
    accessModel: "oauth_with_review",
    houzePaths: [],
    data: [],
    healthData: true,
    operatorSignup: null,
    accessNote:
      "Not planned. Strava's API policy forbids showing data to anyone but the athlete (so no coaches), any use in AI features, caching past 7 days, and combining it with other data, which is exactly what Houze does.",
    notPlanned: true,
  },
];

export function getExternalProvider(id: string): ExternalProviderDefinition | undefined {
  return EXTERNAL_PROVIDERS.find((p) => p.id === id);
}

export function providersWithPath(path: HouzeConnectPath): ExternalProviderDefinition[] {
  return EXTERNAL_PROVIDERS.filter((p) => p.houzePaths.includes(path));
}

/** Prefix used in athlete_signals.source and athlete_external_identities.source_app. */
export function externalSourceKey(id: ExternalProviderId): string {
  return `ext:${id}`;
}

export type ConnectEligibility =
  | { ok: true }
  | { ok: false; reason: "health_data_adult_only" | "path_not_available" | "not_planned" };

/**
 * Phase rule: health and recovery data is adult-only. A high-school athlete's
 * guardian-controlled account cannot authorize wearable health data until the
 * guardian consent scopes for it exist and counsel has reviewed them.
 */
export function evaluateConnectEligibility(input: {
  provider: ExternalProviderDefinition;
  path: HouzeConnectPath;
  athleteClassification: string;
}): ConnectEligibility {
  if (input.provider.notPlanned) return { ok: false, reason: "not_planned" };
  if (!input.provider.houzePaths.includes(input.path)) {
    return { ok: false, reason: "path_not_available" };
  }
  if (input.provider.healthData && input.athleteClassification !== "adult") {
    return { ok: false, reason: "health_data_adult_only" };
  }
  return { ok: true };
}
