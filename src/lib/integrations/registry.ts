/**
 * Canonical Integration Registry.
 *
 * Athlete Graph and Intelligence consume this catalog + normalized signals.
 * They must not depend on a provider's proprietary payload shape.
 *
 * Status is descriptive of *this repository*, not a claim that a live sender
 * is Connected for any athlete. Connection state is computed per athlete.
 */

export const INTEGRATION_PROVIDERS = [
  "athlete_houze",
  "vanta",
  "gamespeed",
  "secrets_to_athleticism",
  "nil_roster",
  "nil_base",
  "athlete_ledger",
  "recruiting_board",
  "recruiting_fitmap",
] as const;

export type IntegrationProvider = (typeof INTEGRATION_PROVIDERS)[number];

export const CONNECTION_TYPES = [
  "native",
  "signed_ingest",
  "pairing_code",
  "planned",
] as const;

export type ConnectionType = (typeof CONNECTION_TYPES)[number];

export const INTEGRATION_STATUSES = [
  "live_ingest",
  "first_party",
  "pairing_ready",
  "planned",
  "absent",
] as const;

export type IntegrationStatus = (typeof INTEGRATION_STATUSES)[number];

export type IntegrationCapability = {
  graph: boolean;
  intelligence: boolean;
  write: boolean;
  lastSync: boolean;
  history: boolean;
};

export type IntegrationDefinition = {
  provider: IntegrationProvider;
  product: string;
  connectionType: ConnectionType;
  status: IntegrationStatus;
  availableData: string[];
  athleteIdentifier: string;
  capabilities: IntegrationCapability;
  entitlementKeys: readonly string[];
  blockers: string[];
  eventPrefixes: readonly string[];
  domains: readonly string[];
};

export const INTEGRATION_REGISTRY: readonly IntegrationDefinition[] = [
  {
    provider: "athlete_houze",
    product: "Athlete Houze session / first-party record",
    connectionType: "native",
    status: "first_party",
    availableData: [
      "profile identity",
      "session intake",
      "recruiting board scores",
      "graph observations",
    ],
    athleteIdentifier: "athletes.id",
    capabilities: {
      graph: true,
      intelligence: true,
      write: true,
      lastSync: false,
      history: true,
    },
    entitlementKeys: ["athlete_graph.basic", "athlete_graph.full"],
    blockers: [],
    eventPrefixes: ["session."],
    domains: [
      "opportunity_identity",
      "academic_life_stability",
      "mindset_behavior",
    ],
  },
  {
    provider: "vanta",
    product: "Vanta",
    connectionType: "signed_ingest",
    status: "live_ingest",
    availableData: [
      "performance assessments",
      "training sessions",
      "form flags",
      "movement measurements",
    ],
    athleteIdentifier: "externalAthleteId + athlete_external_identities",
    capabilities: {
      graph: true,
      intelligence: true,
      write: false,
      lastSync: true,
      history: true,
    },
    entitlementKeys: ["integrations.connect"],
    blockers: [
      "Connected requires ingest credentials plus a linked report for this athlete.",
      "No OAuth token exchange in this repository — server-to-server reports only.",
    ],
    eventPrefixes: ["performance."],
    domains: ["physical_capacity", "movement_quality", "mindset_behavior"],
  },
  {
    provider: "gamespeed",
    product: "GameSpeed",
    connectionType: "signed_ingest",
    status: "live_ingest",
    availableData: [
      "app-recorded practice rounds",
      "reaction / accuracy scores",
      "streaks",
    ],
    athleteIdentifier: "externalAthleteId + athlete_external_identities",
    capabilities: {
      graph: true,
      intelligence: true,
      write: false,
      lastSync: true,
      history: true,
    },
    entitlementKeys: ["integrations.connect"],
    blockers: [
      "Practice-round evidence is source-attested, not independently verified football performance.",
      "Reaction times are in-app drill measurements, not on-field ability or neurological function.",
      "An AHGS pairing code is redeemed by the GameSpeed server for its signed-in account. A round is attached only after Houze accepts it for that athlete.",
      "Coach-facing use requires a separate athlete share choice.",
    ],
    eventPrefixes: ["gamespeed."],
    domains: ["game_processing"],
  },
  {
    provider: "secrets_to_athleticism",
    product: "Secrets of Athleticism",
    connectionType: "pairing_code",
    status: "pairing_ready",
    availableData: [
      "consented learning completions",
      "activity id, kind, title, time, sport, and outcome",
    ],
    athleteIdentifier: "AHSO pairing code redeemed by the signed-in Secrets account",
    capabilities: {
      graph: true,
      intelligence: true,
      write: false,
      lastSync: true,
      history: true,
    },
    entitlementKeys: ["integrations.connect"],
    blockers: [
      "Only a learning completion is accepted: activity id, kind, title, time, sport, and outcome (none, monitor, stop, or completed).",
      "Coaching conversations, journals, health details, and camera media are rejected.",
      "Connected requires a stored non-synthetic completion for this athlete. The Sites sender is not certified by this receiver existing.",
    ],
    eventPrefixes: ["learning.activity."],
    domains: ["mindset_behavior"],
  },
  {
    provider: "nil_roster",
    product: "NIL Roster",
    connectionType: "pairing_code",
    status: "pairing_ready",
    availableData: [
      "profile updates",
      "recruiting interest",
      "portfolio assets",
      "NIL opportunity revisions",
    ],
    athleteIdentifier: "pairing code redeemed by signed-in source user",
    capabilities: {
      graph: true,
      intelligence: true,
      write: false,
      lastSync: true,
      history: true,
    },
    entitlementKeys: ["integrations.connect"],
    blockers: [
      "Production Connected requires consented pairing plus a production nil.opportunity.updated delivery.",
      "Synthetic canary delivery never marks Connected.",
    ],
    eventPrefixes: ["athlete.profile", "recruiting.", "portfolio.", "brand.", "nil."],
    domains: ["opportunity_identity"],
  },
  {
    provider: "nil_base",
    product: "NIL Base",
    connectionType: "planned",
    status: "planned",
    availableData: [],
    athleteIdentifier: "not wired",
    capabilities: {
      graph: false,
      intelligence: false,
      write: false,
      lastSync: false,
      history: false,
    },
    entitlementKeys: ["integrations.connect"],
    blockers: [
      "No ingest contract, identity mapping, or sender exists in this repository.",
    ],
    eventPrefixes: [],
    domains: ["opportunity_identity"],
  },
  {
    provider: "athlete_ledger",
    product: "Athlete Ledger",
    connectionType: "planned",
    status: "absent",
    availableData: [],
    athleteIdentifier: "not present",
    capabilities: {
      graph: false,
      intelligence: false,
      write: false,
      lastSync: false,
      history: false,
    },
    entitlementKeys: ["integrations.connect"],
    blockers: [
      "Named only in NIL Roster reporter ledger-patch docs. Not a Houze first-party integration.",
    ],
    eventPrefixes: [],
    domains: [],
  },
  {
    provider: "recruiting_board",
    product: "Recruiting Board",
    connectionType: "native",
    status: "first_party",
    availableData: [
      "target programs",
      "source verification",
      "outreach drafts (copy-only)",
    ],
    athleteIdentifier: "athletes.id via ownership",
    capabilities: {
      graph: true,
      intelligence: true,
      write: true,
      lastSync: false,
      history: true,
    },
    entitlementKeys: ["recruiting.fitmap"],
    blockers: [],
    eventPrefixes: ["session.recruiting_board"],
    domains: ["opportunity_identity"],
  },
  {
    provider: "recruiting_fitmap",
    product: "Recruiting FitMap",
    connectionType: "native",
    status: "first_party",
    availableData: ["program fit research", "shortlist", "family workflow"],
    athleteIdentifier: "athletes.id via ownership",
    capabilities: {
      graph: true,
      intelligence: true,
      write: true,
      lastSync: false,
      history: true,
    },
    entitlementKeys: ["recruiting.fitmap"],
    blockers: ["FitMap is a guided planning aid, not a live prediction workflow."],
    eventPrefixes: [],
    domains: ["opportunity_identity"],
  },
] as const;

export function getIntegration(provider: string): IntegrationDefinition | undefined {
  return INTEGRATION_REGISTRY.find((item) => item.provider === provider);
}

export function ingestCapableProviders(): IntegrationProvider[] {
  return INTEGRATION_REGISTRY.filter(
    (item) => item.status === "live_ingest" || item.status === "pairing_ready",
  ).map((item) => item.provider);
}

export function graphCapableProviders(): IntegrationProvider[] {
  return INTEGRATION_REGISTRY.filter((item) => item.capabilities.graph).map(
    (item) => item.provider,
  );
}
