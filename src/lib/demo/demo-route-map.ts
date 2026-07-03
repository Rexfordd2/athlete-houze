import type { DemoAudience, DemoRouteStep } from "./types";

const PITCHES = {
  parent:
    "See how Athlete Houze helps your athlete develop, organize proof, and understand next steps — without hype or outcome guarantees.",
  athlete:
    "This shows what to work on, how to prove progress, and how to become easier to evaluate.",
  coach:
    "This gives structure around development, visibility, documentation, and family communication.",
  school:
    "This gives structure around development, visibility, documentation, and family communication.",
  sponsor:
    "This creates a safer way to understand athlete fit, proof, and campaign readiness.",
  investor:
    "This proves the wedge: athlete assessment, passport, proof, pilot traction, and GTM pipeline.",
  operator:
    "This is the back office for running the athlete growth engine.",
  general:
    "Walk through the full Athlete Houze wedge from command center to proof layers.",
} as const satisfies Record<DemoAudience, string>;

function pitchFor(): Record<DemoAudience, string> {
  return { ...PITCHES };
}

export const DEMO_ROUTE_MAP: DemoRouteStep[] = [
  {
    stepKey: "command-center",
    stepOrder: 1,
    title: "Athlete Houze Command Center",
    routePath: "/dashboard",
    audiencePitch: pitchFor(),
    operatorNotes:
      "Start here. Show momentum gauges, today's missions, and the operating system view.",
    expectedState: {
      hasAthleteGraph: true,
      hasMomentumScores: true,
      readOnly: true,
    },
  },
  {
    stepKey: "ai-growth-staff",
    stepOrder: 2,
    title: "Run AI Growth Staff",
    routePath: "/dashboard",
    audiencePitch: pitchFor(),
    operatorNotes:
      "Scroll to orchestration panel. Show Houze GM recommendations and notification drafts (drafts only).",
    expectedState: {
      hasOrchestration: true,
      hasNotificationDrafts: true,
      mutationsExplicit: true,
    },
  },
  {
    stepKey: "athlete-passport",
    stepOrder: 3,
    title: "Athlete Passport",
    routePath: "/dashboard/passport",
    audiencePitch: pitchFor(),
    operatorNotes:
      "Show identity, readiness score, proof cards, and assessment report. Emphasize share-safe review.",
    expectedState: {
      hasPassport: true,
      hasProofCards: true,
      shareSafe: true,
    },
  },
  {
    stepKey: "pilot-proof",
    stepOrder: 4,
    title: "Pilot Proof",
    routePath: "/dashboard/pilot-proof",
    audiencePitch: pitchFor(),
    operatorNotes:
      "Show assessment event, founding package, sponsor readiness, and funnel proof metrics.",
    expectedState: {
      hasCohort: true,
      hasFoundingPackage: true,
      noInventedRevenue: true,
    },
  },
  {
    stepKey: "gtm-proof",
    stepOrder: 5,
    title: "GTM Proof",
    routePath: "/dashboard/gtm-proof",
    audiencePitch: pitchFor(),
    operatorNotes:
      "Show customer discovery, partner pipeline, commitments, outreach drafts, and investor proof.",
    expectedState: {
      hasDiscoveryInterviews: true,
      hasPartnerPipeline: true,
      draftsOnly: true,
    },
  },
  {
    stepKey: "public-share",
    stepOrder: 6,
    title: "Public-Safe Share View",
    routePath: "/passport/share/[token]",
    audiencePitch: pitchFor(),
    operatorNotes:
      "Open published share link if available. Show approved, public-safe athlete proof only.",
    expectedState: {
      requiresPublishedPassport: true,
      noPrivateMetadata: true,
    },
  },
  {
    stepKey: "health",
    stepOrder: 7,
    title: "System Health",
    routePath: "/dev/health",
    audiencePitch: pitchFor(),
    operatorNotes:
      "Optional operator view. Show DB/seed/config diagnostics without secrets.",
    expectedState: {
      noSecrets: true,
      diagnosticsOnly: true,
    },
  },
];

export function getDemoRouteMap(): DemoRouteStep[] {
  return DEMO_ROUTE_MAP;
}

export function getAudiencePitch(
  stepKey: string,
  audience: DemoAudience,
): string | null {
  const step = DEMO_ROUTE_MAP.find((s) => s.stepKey === stepKey);
  if (!step) return null;
  return step.audiencePitch[audience] ?? step.audiencePitch.general;
}

export function resolveShareRoutePath(token: string): string {
  return `/passport/share/${token}`;
}
