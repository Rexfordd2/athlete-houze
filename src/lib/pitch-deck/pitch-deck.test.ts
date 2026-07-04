import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { hasUnsafeGuaranteeLanguage } from "@/lib/demo/types";
import {
  buildEvidenceFromData,
  getInvestorProofSummaryStatic,
  getPublicDemoSummary,
  PITCH_DECK_SLIDES,
} from "@/lib/pitch-deck";
import type { getGtmProofDashboard } from "@/lib/gtm-proof/get-gtm-proof-dashboard";
import type { getPilotProofDashboard } from "@/lib/pilot-proof/get-pilot-proof-dashboard";
import { DEMO_COHORT_KEY } from "@/lib/pilot-proof/types";

type PilotDashboardFixture = NonNullable<
  Awaited<ReturnType<typeof getPilotProofDashboard>>
>;
type GtmDashboardFixture = NonNullable<
  Awaited<ReturnType<typeof getGtmProofDashboard>>
>;

const docsDir = path.join(process.cwd(), "docs");
const appDir = path.join(process.cwd(), "src/app");

function lineUsesBannedLanguageAffirmatively(line: string): boolean {
  const trimmed = line.trim();
  if (
    trimmed.startsWith("- Guaranteed") ||
    trimmed.startsWith("| Guaranteed") ||
    trimmed.includes("Do not say") ||
    trimmed.includes("Do not claim") ||
    trimmed.includes("Do not guarantee") ||
    trimmed.includes("not hope or") ||
    trimmed.includes("not deal guarantees") ||
    trimmed.includes("outcome guarantees") ||
    trimmed.includes("not a guarantee") ||
    trimmed.includes("≠ guaranteed") ||
    trimmed.includes("Banned Claims") ||
    trimmed.includes("## Banned")
  ) {
    return false;
  }
  return BANNED_DOC_PATTERNS.some((pattern) => pattern.test(line));
}

function docHasAffirmativeBannedLanguage(content: string): string | null {
  for (const line of content.split("\n")) {
    if (lineUsesBannedLanguageAffirmatively(line)) {
      return line.trim();
    }
  }
  return null;
}

const BANNED_DOC_PATTERNS = [
  /guaranteed scholarship/i,
  /guaranteed recruiting result/i,
  /guaranteed NIL deal/i,
  /guaranteed sponsor money/i,
  /guaranteed followers/i,
  /guaranteed offer/i,
  /ncaa approved/i,
  /compliance guaranteed/i,
  /injury proof/i,
  /prevents injury/i,
];

const SPRINT_10_DOCS = [
  "FOUNDER_DEMO_SCRIPT.md",
  "INVESTOR_PACKAGE.md",
  "BUYER_ONE_PAGER.md",
  "SAFETY_CLAIMS.md",
  "UPDATED_PITCH_DECK_ALIGNMENT.md",
];

describe("Sprint 10 · getPublicDemoSummary", () => {
  it("returns deck-aligned headline, subheadline, proof, trust, and moat lines", () => {
    const summary = getPublicDemoSummary();
    expect(summary.headline).toBe("The AI Growth Staff for the Modern Athlete");
    expect(summary.subheadline).toBe(
      "The athlete trains. Athlete Houze runs the growth engine.",
    );
    expect(summary.proofLine).toBe(
      "Effort becomes proof. Proof becomes trust. Trust becomes opportunity.",
    );
    expect(summary.trustLine).toBe("Momentum, not magic.");
    expect(summary.moatLine).toBe("The moat is the Athlete Graph.");
  });
});

describe("Sprint 10 · getInvestorProofSummary", () => {
  it("includes all deck narrative sections including Athlete Graph moat", () => {
    const summary = getInvestorProofSummaryStatic();
    expect(summary.deckThesis).toContain("AI Growth Staff");
    expect(summary.problem).toContain("invisible");
    expect(summary.familyPain).toContain("momentum");
    expect(summary.growthEngineSolution).toContain("growth engine");
    expect(summary.agentSystem).toContain("agent");
    expect(summary.trainingIntelligence).toContain("what to train");
    expect(summary.recruitingFit).toContain("fit");
    expect(summary.contentDistribution).toContain("content");
    expect(summary.nilRosterConversion).toContain("NILRoster");
    expect(summary.sponsorReliability).toContain("proof");
    expect(summary.alumniGrowthChannel.toLowerCase()).toContain("alumni");
    expect(summary.stakeholderMomentum).toContain("stakeholder");
    expect(summary.monetizationPath).toContain("assessments");
    expect(summary.wedgeStrategy).toContain("Growth Sprint");
    expect(summary.safetyTrust).toContain("Momentum, not magic");
    expect(summary.athleteGraphMoat).toContain("Athlete Graph");
    expect(summary.currentProof.length).toBeGreaterThan(0);
    expect(summary.notYetProven.length).toBeGreaterThan(0);
    expect(summary.nextMilestones.length).toBeGreaterThan(0);
  });

  it("static summary does not fabricate traction metrics", () => {
    const summary = getInvestorProofSummaryStatic();
    const serialized = JSON.stringify(summary);
    expect(serialized).not.toMatch(/\$\d{3,}/);
    expect(serialized).not.toMatch(/1000\+ athletes/i);
    expect(serialized).not.toMatch(/guaranteed scholarship/i);
    expect(serialized).not.toMatch(/guaranteed NIL deal/i);
    expect(summary.currentProof.every((p) => !p.match(/^\d+ customers/i))).toBe(
      true,
    );
  });
});

function makeEmptyFunnel() {
  return {
    interested: 0,
    registered: 0,
    attended: 0,
    assessmentCompleted: 0,
    passportPublished: 0,
    shareLinkCreated: 0,
    sponsorReady: 0,
    packageActiveOrCompleted: 0,
  };
}

function makeDemoPilotDashboard(): PilotDashboardFixture {
  return {
    cohort: {
      id: "cohort-demo",
      cohortKey: DEMO_COHORT_KEY,
      name: "Founding Athlete Demo Cohort",
      description: "Demo launch cohort for founding athlete wedge proof",
      status: "active" as const,
      targetAthleteCount: 25,
      enrolledAthleteCount: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    counts: {
      enrolledAthletes: 1,
      activeEvents: 1,
      foundingPackages: 1,
      sponsorReadinessRecords: 1,
    },
    assessmentEvents: [],
    registrations: [
      {
        id: "reg-1",
        eventId: "evt-1",
        athleteId: DEMO_ATHLETE_ID,
        prospectName: null,
        sport: null,
        graduationYear: null,
        status: "registered" as const,
        source: "demo-seed",
        createdAt: new Date().toISOString(),
      },
    ],
    foundingPackages: [
      {
        id: "pkg-1",
        athleteId: DEMO_ATHLETE_ID,
        packageKey: "founding-athlete-passport",
        packageName: "Founding Athlete Passport",
        status: "active" as const,
        paymentStatus: "unpaid" as const,
        priceCents: 29900,
        depositAmountCents: null,
        deliverables: [],
        completedDeliverables: [],
        passportId: "passport-1",
        assessmentReportId: null,
        shareLinkId: null,
      },
    ],
    sponsorReadinessRecords: [],
    latestMetrics: null,
    conversionFunnel: {
      ...makeEmptyFunnel(),
      registered: 1,
      passportPublished: 1,
      sponsorReady: 1,
    },
    missingProofItems: [],
    investorProofSummary: {
      headline: "demo",
      wedgeStage: "demo",
      proofHighlights: [],
      revenueNote: "",
      pipelineNote: "",
    },
  } as unknown as PilotDashboardFixture;
}

function makeRealPilotDashboard(): PilotDashboardFixture {
  return {
    cohort: {
      id: "cohort-live",
      cohortKey: "spring-2026-pilot",
      name: "Spring 2026 Founding Athletes",
      description: "First manually tracked pilot cohort",
      status: "active" as const,
      targetAthleteCount: 10,
      enrolledAthleteCount: 2,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    counts: {
      enrolledAthletes: 2,
      activeEvents: 1,
      foundingPackages: 2,
      sponsorReadinessRecords: 0,
    },
    assessmentEvents: [],
    registrations: [
      {
        id: "reg-live",
        eventId: "evt-live",
        athleteId: "11111111-1111-4111-8111-111111111111",
        prospectName: null,
        sport: null,
        graduationYear: null,
        status: "registered" as const,
        source: "manual-entry",
        createdAt: new Date().toISOString(),
      },
    ],
    foundingPackages: [
      {
        id: "pkg-live",
        athleteId: "11111111-1111-4111-8111-111111111111",
        packageKey: "founding-athlete-passport",
        packageName: "Founding Athlete Passport",
        status: "active" as const,
        paymentStatus: "deposit_paid" as const,
        priceCents: 29900,
        depositAmountCents: 5000,
        deliverables: [],
        completedDeliverables: [],
        passportId: "passport-live",
        assessmentReportId: null,
        shareLinkId: null,
      },
    ],
    sponsorReadinessRecords: [],
    latestMetrics: null,
    conversionFunnel: {
      ...makeEmptyFunnel(),
      registered: 1,
      passportPublished: 1,
    },
    missingProofItems: [],
    investorProofSummary: {
      headline: "live",
      wedgeStage: "live",
      proofHighlights: [],
      revenueNote: "",
      pipelineNote: "",
    },
  } as unknown as PilotDashboardFixture;
}

function makeDemoGtmDashboard(): GtmDashboardFixture {
  const contacts = [
    {
      id: "contact-1",
      contactKey: "maria",
      contactType: "parent" as const,
      displayName: "Maria Thompson",
      organizationName: null,
      roleTitle: null,
      location: null,
      source: "demo-seed",
      status: "qualified" as const,
      relationshipStrength: "warm" as const,
      createdAt: new Date().toISOString(),
    },
    {
      id: "contact-2",
      contactKey: "david",
      contactType: "parent" as const,
      displayName: "David Chen",
      organizationName: null,
      roleTitle: null,
      location: null,
      source: "demo-seed",
      status: "qualified" as const,
      relationshipStrength: null,
      createdAt: new Date().toISOString(),
    },
  ];

  return {
    latestMetrics: {
      metricKey: "demo",
      metricDate: "2026-06-15",
      interviewsCompletedCount: 2,
      parentInterviewsCount: 2,
      athleteInterviewsCount: 0,
      coachInterviewsCount: 0,
      sponsorInterviewsCount: 0,
      qualifiedContactsCount: 2,
      foundingReservationsCount: 1,
      activePackagesCount: 1,
      completedPassportsCount: 1,
      publishedPassportsCount: 1,
      pilotCommitmentsCount: 1,
      sponsorPipelineCount: 1,
      sponsorLoiCount: 0,
      confirmedRevenueCents: 0,
      pipelineValueCents: 1500000,
    },
    contacts,
    contactSummary: [{ segment: "parent" as const, count: 2, qualified: 2 }],
    discoveryInterviews: [
      {
        id: "int-1",
        contactId: "contact-1",
        interviewKey: "int-1",
        segment: "parent" as const,
        status: "completed" as const,
        interviewDate: "2026-06-15",
        painScore: 4,
        willingnessToPayScore: 3,
        urgencyScore: null,
        trustScore: null,
        summary: "Demo interview summary",
        keyPains: [],
        objections: [],
        requestedFeatures: [],
        followUpNeeded: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: "int-2",
        contactId: "contact-2",
        interviewKey: "int-2",
        segment: "parent" as const,
        status: "completed" as const,
        interviewDate: "2026-06-15",
        painScore: 5,
        willingnessToPayScore: 4,
        urgencyScore: null,
        trustScore: null,
        summary: "Demo interview summary",
        keyPains: [],
        objections: [],
        requestedFeatures: [],
        followUpNeeded: false,
        createdAt: new Date().toISOString(),
      },
    ],
    partnerPipeline: [],
    pilotCommitments: [
      {
        id: "commit-demo-reservation",
        commitmentKey: "demo-founding-reservation",
        commitmentType: "founding_athlete_reservation" as const,
        contactId: "contact-1",
        partnerId: null,
        cohortId: "cohort-demo",
        athleteId: DEMO_ATHLETE_ID,
        packageId: "pkg-demo",
        status: "verbal" as const,
        amountCents: 29900,
        isRevenueConfirmed: false,
        evidenceType: "note" as const,
        evidenceSummary: "Verbal interest from parent contact — not confirmed revenue",
        startDate: null,
        endDate: null,
        createdAt: new Date().toISOString(),
      },
    ],
    outreachDrafts: [],
    conversionMilestones: [],
    investorProofSummary: {
      proven: [],
      notProvenYet: [],
      missingEvidence: [],
      nextProofActions: [],
    },
    missingProofChecklist: [],
  } as unknown as GtmDashboardFixture;
}

function makeRealGtmDashboard(): GtmDashboardFixture {
  const contacts = [
    {
      id: "contact-live",
      contactKey: "live-parent",
      contactType: "parent" as const,
      displayName: "Parent Contact",
      organizationName: null,
      roleTitle: null,
      location: null,
      source: "manual-entry",
      status: "qualified" as const,
      relationshipStrength: null,
      createdAt: new Date().toISOString(),
    },
  ];

  return {
    latestMetrics: {
      metricKey: "live",
      metricDate: "2026-07-01",
      interviewsCompletedCount: 1,
      parentInterviewsCount: 1,
      athleteInterviewsCount: 0,
      coachInterviewsCount: 0,
      sponsorInterviewsCount: 0,
      qualifiedContactsCount: 1,
      foundingReservationsCount: 1,
      activePackagesCount: 1,
      completedPassportsCount: 1,
      publishedPassportsCount: 1,
      pilotCommitmentsCount: 1,
      sponsorPipelineCount: 0,
      sponsorLoiCount: 0,
      confirmedRevenueCents: 50000,
      pipelineValueCents: 0,
    },
    contacts,
    contactSummary: [{ segment: "parent" as const, count: 1, qualified: 1 }],
    discoveryInterviews: [
      {
        id: "int-live",
        contactId: "contact-live",
        interviewKey: "int-live",
        segment: "parent" as const,
        status: "completed" as const,
        interviewDate: "2026-07-01",
        painScore: 4,
        willingnessToPayScore: 4,
        urgencyScore: null,
        trustScore: null,
        summary: "Live founder interview",
        keyPains: [],
        objections: [],
        requestedFeatures: [],
        followUpNeeded: false,
        createdAt: new Date().toISOString(),
      },
    ],
    partnerPipeline: [],
    pilotCommitments: [
      {
        id: "commit-live-reservation",
        commitmentKey: "live-founding-reservation",
        commitmentType: "founding_athlete_reservation" as const,
        contactId: "contact-live",
        partnerId: null,
        cohortId: "cohort-live",
        athleteId: "11111111-1111-4111-8111-111111111111",
        packageId: "pkg-live",
        status: "verbal" as const,
        amountCents: 29900,
        isRevenueConfirmed: false,
        evidenceType: "note" as const,
        evidenceSummary: "Manual founding athlete reservation recorded",
        startDate: null,
        endDate: null,
        createdAt: new Date().toISOString(),
      },
      {
        id: "commit-live-revenue",
        commitmentKey: "live-confirmed-revenue",
        commitmentType: "founding_athlete_reservation" as const,
        contactId: "contact-live",
        partnerId: null,
        cohortId: "cohort-live",
        athleteId: "11111111-1111-4111-8111-111111111111",
        packageId: "pkg-live",
        status: "active" as const,
        amountCents: 50000,
        isRevenueConfirmed: true,
        evidenceType: "invoice" as const,
        evidenceSummary: "Manual deposit recorded",
        startDate: null,
        endDate: null,
        createdAt: new Date().toISOString(),
      },
    ],
    outreachDrafts: [],
    conversionMilestones: [],
    investorProofSummary: {
      proven: [],
      notProvenYet: [],
      missingEvidence: [],
      nextProofActions: [],
    },
    missingProofChecklist: [],
  } as unknown as GtmDashboardFixture;
}

function makeMixedGtmDashboard(): GtmDashboardFixture {
  const contacts = [
    {
      id: "contact-demo",
      contactKey: "maria",
      contactType: "parent" as const,
      displayName: "Maria Thompson",
      organizationName: null,
      roleTitle: null,
      location: null,
      source: "demo-seed",
      status: "qualified" as const,
      relationshipStrength: "warm" as const,
      createdAt: new Date().toISOString(),
    },
    {
      id: "contact-live",
      contactKey: "live-parent",
      contactType: "parent" as const,
      displayName: "Parent Contact",
      organizationName: null,
      roleTitle: null,
      location: null,
      source: "manual-entry",
      status: "interested" as const,
      relationshipStrength: null,
      createdAt: new Date().toISOString(),
    },
  ];

  return {
    latestMetrics: {
      metricKey: "mixed",
      metricDate: "2026-07-01",
      interviewsCompletedCount: 2,
      parentInterviewsCount: 2,
      athleteInterviewsCount: 0,
      coachInterviewsCount: 0,
      sponsorInterviewsCount: 0,
      qualifiedContactsCount: 1,
      foundingReservationsCount: 1,
      activePackagesCount: 1,
      completedPassportsCount: 0,
      publishedPassportsCount: 0,
      pilotCommitmentsCount: 2,
      sponsorPipelineCount: 1,
      sponsorLoiCount: 0,
      confirmedRevenueCents: 250000,
      pipelineValueCents: 1750000,
    },
    contacts,
    contactSummary: [{ segment: "parent" as const, count: 2, qualified: 1 }],
    discoveryInterviews: [
      {
        id: "int-demo",
        contactId: "contact-demo",
        interviewKey: "int-demo",
        segment: "parent" as const,
        status: "completed" as const,
        interviewDate: "2026-06-15",
        painScore: 4,
        willingnessToPayScore: 3,
        urgencyScore: null,
        trustScore: null,
        summary: "Demo interview summary",
        keyPains: [],
        objections: [],
        requestedFeatures: [],
        followUpNeeded: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: "int-live",
        contactId: "contact-live",
        interviewKey: "int-live",
        segment: "parent" as const,
        status: "completed" as const,
        interviewDate: "2026-07-01",
        painScore: 4,
        willingnessToPayScore: 4,
        urgencyScore: null,
        trustScore: null,
        summary: "Live founder interview",
        keyPains: [],
        objections: [],
        requestedFeatures: [],
        followUpNeeded: false,
        createdAt: new Date().toISOString(),
      },
    ],
    partnerPipeline: [
      {
        id: "partner-demo",
        partnerKey: "demo-school",
        partnerType: "school" as const,
        name: "Mission Viejo High School",
        primaryContactId: "contact-demo",
        stage: "discovery_completed" as const,
        priority: "high" as const,
        estimatedValueCents: 1500000,
        probability: 40,
        targetCloseDate: null,
        nextStep: "Schedule pilot proposal review",
        createdAt: new Date().toISOString(),
      },
    ],
    pilotCommitments: [
      {
        id: "commit-demo-reservation",
        commitmentKey: "demo-founding-reservation",
        commitmentType: "founding_athlete_reservation" as const,
        contactId: "contact-demo",
        partnerId: null,
        cohortId: "cohort-demo",
        athleteId: DEMO_ATHLETE_ID,
        packageId: "pkg-demo",
        status: "verbal" as const,
        amountCents: 29900,
        isRevenueConfirmed: false,
        evidenceType: "note" as const,
        evidenceSummary: "Verbal interest from parent contact — not confirmed revenue",
        startDate: null,
        endDate: null,
        createdAt: new Date().toISOString(),
      },
      {
        id: "commit-demo-revenue",
        commitmentKey: "demo-confirmed-revenue",
        commitmentType: "sponsor_interest" as const,
        contactId: "contact-demo",
        partnerId: "partner-demo",
        cohortId: null,
        athleteId: null,
        packageId: null,
        status: "verbal" as const,
        amountCents: 250000,
        isRevenueConfirmed: true,
        evidenceType: "note" as const,
        evidenceSummary: "Demo sponsor interest — not confirmed revenue",
        startDate: null,
        endDate: null,
        createdAt: new Date().toISOString(),
      },
    ],
    outreachDrafts: [],
    conversionMilestones: [],
    investorProofSummary: {
      proven: [],
      notProvenYet: [],
      missingEvidence: [],
      nextProofActions: [],
    },
    missingProofChecklist: [],
  } as unknown as GtmDashboardFixture;
}

describe("Sprint 10 · investor proof safety", () => {
  it("does not promote demo-seeded pilot/GTM records to currentProof", () => {
    vi.stubEnv("APP_ENV", "demo_readonly");
    vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "true");

    const evidence = buildEvidenceFromData(
      makeDemoPilotDashboard(),
      makeDemoGtmDashboard(),
    );

    expect(evidence.currentProof).toEqual([]);
    expect(evidence.demoWalkthroughData?.length).toBeGreaterThan(0);
    expect(
      evidence.notYetProven.some((item) =>
        item.includes("Demo-seeded GTM walkthrough data is present"),
      ),
    ).toBe(true);
    expect(
      evidence.notYetProven.some((item) =>
        item.includes("demo-seeded walkthrough data is present"),
      ),
    ).toBe(true);
    expect(evidence.currentProof.join(" ")).not.toMatch(/Maria Thompson/i);
    expect(evidence.currentProof.join(" ")).not.toMatch(/Founding Athlete Demo Cohort/);

    vi.unstubAllEnvs();
  });

  it("allows real manual non-demo records in currentProof", () => {
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "false");

    const evidence = buildEvidenceFromData(
      makeRealPilotDashboard(),
      makeRealGtmDashboard(),
    );

    expect(
      evidence.currentProof.some((item) =>
        item.includes('Pilot cohort "Spring 2026 Founding Athletes"'),
      ),
    ).toBe(true);
    expect(
      evidence.currentProof.some((item) =>
        item.includes("customer discovery interviews completed"),
      ),
    ).toBe(true);
    expect(
      evidence.currentProof.some((item) =>
        item.includes("qualified GTM contacts tracked"),
      ),
    ).toBe(true);
    expect(
      evidence.currentProof.some((item) =>
        item.includes("founding athlete reservations logged"),
      ),
    ).toBe(true);
    expect(
      evidence.currentProof.some((item) =>
        item.includes("Confirmed revenue evidenced"),
      ),
    ).toBe(true);
    expect(evidence.demoWalkthroughData).toBeUndefined();

    vi.unstubAllEnvs();
  });

  it("does not promote mixed demo aggregate reservations to currentProof", () => {
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "false");

    const evidence = buildEvidenceFromData(null, makeMixedGtmDashboard());

    expect(
      evidence.currentProof.some((item) =>
        item.includes("founding athlete reservations logged"),
      ),
    ).toBe(false);
    expect(
      evidence.demoWalkthroughData?.some((item) =>
        item.includes("demo-seeded founding athlete reservations"),
      ),
    ).toBe(true);
    expect(
      evidence.currentProof.some((item) =>
        item.includes("Confirmed revenue evidenced"),
      ),
    ).toBe(false);
    expect(
      evidence.demoWalkthroughData?.some((item) =>
        item.includes("Demo walkthrough revenue figure present"),
      ),
    ).toBe(true);
    expect(
      evidence.demoWalkthroughData?.some((item) =>
        item.includes("demo walkthrough pipeline value"),
      ),
    ).toBe(true);

    vi.unstubAllEnvs();
  });

  it("allows real reservations tied to real manual contacts in currentProof", () => {
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "false");

    const gtm = makeMixedGtmDashboard();
    gtm.pilotCommitments = [
      ...gtm.pilotCommitments,
      {
        id: "commit-live-reservation",
        commitmentKey: "live-founding-reservation",
        commitmentType: "founding_athlete_reservation",
        contactId: "contact-live",
        partnerId: null,
        cohortId: "cohort-live",
        athleteId: "11111111-1111-4111-8111-111111111111",
        packageId: "pkg-live",
        status: "verbal",
        amountCents: 29900,
        isRevenueConfirmed: false,
        evidenceType: "note",
        evidenceSummary: "Manual founding athlete reservation recorded",
        startDate: null,
        endDate: null,
        createdAt: new Date().toISOString(),
      },
    ];

    const evidence = buildEvidenceFromData(null, gtm);

    expect(
      evidence.currentProof.some((item) =>
        item.includes("1 founding athlete reservations logged"),
      ),
    ).toBe(true);
    expect(
      evidence.demoWalkthroughData?.some((item) =>
        item.includes("demo-seeded founding athlete reservations"),
      ),
    ).toBe(true);

    vi.unstubAllEnvs();
  });

  it("counts demo and real completed interviews separately", () => {
    vi.stubEnv("APP_ENV", "local");
    vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "false");

    const evidence = buildEvidenceFromData(null, makeMixedGtmDashboard());

    expect(
      evidence.currentProof.some((item) =>
        item.includes("1 customer discovery interviews completed"),
      ),
    ).toBe(true);
    expect(
      evidence.demoWalkthroughData?.some((item) =>
        item.includes("1 demo-seeded discovery interviews excluded from traction proof"),
      ),
    ).toBe(true);

    vi.unstubAllEnvs();
  });

  it("keeps missing dashboard data in notYetProven", () => {
    const evidence = buildEvidenceFromData(null, null);

    expect(evidence.currentProof).toEqual([]);
    expect(evidence.notYetProven).toContain("Pilot cohort proof layer");
    expect(evidence.notYetProven).toContain("GTM proof pipeline");
    expect(evidence.demoWalkthroughData).toBeUndefined();
  });

  it("avoids guarantee language, PII, secrets, and Get Recruited leaks in evidence", () => {
    vi.stubEnv("APP_ENV", "demo_readonly");

    const evidence = buildEvidenceFromData(
      makeDemoPilotDashboard(),
      makeDemoGtmDashboard(),
    );
    const serialized = JSON.stringify(evidence);

    expect(serialized).not.toMatch(/guaranteed scholarship/i);
    expect(serialized).not.toMatch(/guaranteed NIL deal/i);
    expect(serialized).not.toMatch(/\bGet Recruited\b/i);
    expect(serialized).not.toMatch(/maria\.thompson@/i);
    expect(serialized).not.toMatch(/postgresql:\/\//);
    expect(serialized).not.toMatch(/\bsk-[a-zA-Z0-9]{10,}\b/);
    expect(hasUnsafeGuaranteeLanguage(serialized)).toBe(false);

    vi.unstubAllEnvs();
  });

  it("investor package page renders demo walkthrough bucket when present", () => {
    const component = readFileSync(
      path.join(process.cwd(), "src/components/pitch-deck/InvestorPackagePage.tsx"),
      "utf8",
    );
    expect(component).toContain("demoWalkthroughData");
    expect(component).toContain("Demo Walkthrough Data (Not Real Traction)");
  });
});

describe("Sprint 10 · /demo page positioning", () => {
  it("includes AI Growth Staff positioning", () => {
    const source = readFileSync(path.join(appDir, "demo/page.tsx"), "utf8");
    const component = readFileSync(
      path.join(process.cwd(), "src/components/pitch-deck/PublicDemoPage.tsx"),
      "utf8",
    );
    expect(source).toContain("PublicDemoPage");
    expect(component).toContain("AI Growth Staff");
    expect(component).toContain("getPublicDemoSummary");
  });

  it('includes "Momentum, not magic" trust promise', () => {
    const component = readFileSync(
      path.join(process.cwd(), "src/components/pitch-deck/PublicDemoPage.tsx"),
      "utf8",
    );
    expect(component).toContain("summary.trustLine");
    expect(getPublicDemoSummary().trustLine).toBe("Momentum, not magic.");
  });
});

describe("Sprint 10 · /investor-package deck narrative", () => {
  it("follows deck order sections", () => {
    const component = readFileSync(
      path.join(process.cwd(), "src/components/pitch-deck/InvestorPackagePage.tsx"),
      "utf8",
    );
    expect(component).toContain('id: "problem"');
    expect(component).toContain('id: "family-pain"');
    expect(component).toContain('id: "moat"');
    expect(component).toContain("Athlete Graph");
    const page = readFileSync(
      path.join(appDir, "investor-package/page.tsx"),
      "utf8",
    );
    expect(page).toContain("getInvestorProofSummary");
  });

  it("page loads summary from getInvestorProofSummary with db", () => {
    const source = readFileSync(
      path.join(appDir, "investor-package/page.tsx"),
      "utf8",
    );
    expect(source).toContain("getInvestorProofSummary");
    expect(source).not.toMatch(/1000\+/);
    expect(source).not.toContain("guaranteed recruiting");
  });
});

describe("Sprint 10 · pitch deck slides metadata", () => {
  it("defines 20 slides with route mappings", () => {
    expect(PITCH_DECK_SLIDES).toHaveLength(20);
    expect(PITCH_DECK_SLIDES[0]?.routePath).toBe("/demo");
    expect(PITCH_DECK_SLIDES[19]?.publicSafeCopy).toContain("Recruiting-Ready");
  });
});

describe("Sprint 10 · docs pitch deck alignment", () => {
  it("includes updated pitch deck alignment doc", () => {
    const content = readFileSync(
      path.join(docsDir, "UPDATED_PITCH_DECK_ALIGNMENT.md"),
      "utf8",
    );
    expect(content).toContain("20-Slide Outline");
    expect(content).toContain("/demo");
    expect(content).toContain("/investor-package");
  });

  it("founder demo script maps slides to routes", () => {
    const content = readFileSync(
      path.join(docsDir, "FOUNDER_DEMO_SCRIPT.md"),
      "utf8",
    );
    expect(content).toContain("Open `/demo`");
    expect(content).toContain("/dashboard/passport");
    expect(content).toContain("Recruiting-Ready");
  });

  for (const file of SPRINT_10_DOCS) {
    it(`${file} does not use banned guarantee language affirmatively`, () => {
      const content = readFileSync(path.join(docsDir, file), "utf8");
      if (file === "SAFETY_CLAIMS.md") {
        expect(content).toMatch(/## Allowed Terms/);
        expect(content).toMatch(/## Banned Claims/);
        expect(content).toContain("momentum");
        expect(content).toContain("growth sprint");
        return;
      }
      const violation = docHasAffirmativeBannedLanguage(content);
      expect(violation).toBeNull();
    });
  }

  it("SAFETY_CLAIMS lists banned deck terms explicitly", () => {
    const content = readFileSync(path.join(docsDir, "SAFETY_CLAIMS.md"), "utf8");
    expect(content).toContain("Guaranteed recruiting result");
    expect(content).toContain("NCAA approved");
    expect(content.toLowerCase()).toContain("prevents injury");
  });
});

describe("Sprint 10 · docs allowed terms", () => {
  it("SAFETY_CLAIMS lists allowed deck-safe terms", () => {
    const content = readFileSync(path.join(docsDir, "SAFETY_CLAIMS.md"), "utf8");
    expect(content).toContain("momentum");
    expect(content).toContain("opportunity-readiness");
    expect(content).toContain("growth sprint");
  });
});

describe("Sprint 10 · public-safe closing rewrite", () => {
  it('uses "Recruiting-Ready" not "Get Recruited" on public demo', () => {
    const component = readFileSync(
      path.join(process.cwd(), "src/components/pitch-deck/PublicDemoPage.tsx"),
      "utf8",
    );
    expect(component).toContain("PUBLIC_SAFE_CLOSING_LINE");
    expect(component).not.toMatch(/\bGet Recruited\b/i);
  });

  it("investor deck slide 20 uses public-safe title", async () => {
    const { investorDeckSlides } = await import("@/lib/investor-deck");
    const slide20 = investorDeckSlides.find((s) => s.id === 20);
    expect(slide20?.title).toContain("Recruiting-Ready");
    expect(slide20?.title).not.toMatch(/\bGet Recruited\b/i);
  });
});

describe("Sprint 10 · guarantee language guard", () => {
  it("detects expanded banned patterns", () => {
    expect(hasUnsafeGuaranteeLanguage("NCAA approved program")).toBe(true);
    expect(hasUnsafeGuaranteeLanguage("compliance guaranteed")).toBe(true);
    expect(hasUnsafeGuaranteeLanguage("prevents injury")).toBe(true);
    expect(hasUnsafeGuaranteeLanguage("momentum, not magic")).toBe(false);
    expect(hasUnsafeGuaranteeLanguage("Get Recruiting-Ready")).toBe(false);
  });
});

describe("Sprint 10 · required deliverables exist", () => {
  it("/demo route is present", () => {
    expect(() =>
      readFileSync(path.join(appDir, "demo/page.tsx"), "utf8"),
    ).not.toThrow();
  });

  it("required pitch deck docs exist", () => {
    for (const file of SPRINT_10_DOCS) {
      expect(() => readFileSync(path.join(docsDir, file), "utf8")).not.toThrow();
    }
  });
});

describe("Sprint 10 · public copy safety", () => {
  const publicSources = [
    "src/components/pitch-deck/PublicDemoPage.tsx",
    "src/components/hero/CinematicHero.tsx",
    "src/components/layout/AnnouncementBar.tsx",
    "src/components/investor/InvestorSection.tsx",
    "src/app/demo/page.tsx",
  ];

  const unsafeOutcomePatterns = [
    /\bget paid\b/i,
    /\bget recruited\b/i,
    /\bwill get recruited\b/i,
    /\bearn at scale\b/i,
  ];

  for (const relPath of publicSources) {
    it(`${relPath} avoids outcome-ish public promises`, () => {
      const content = readFileSync(path.join(process.cwd(), relPath), "utf8");
      for (const pattern of unsafeOutcomePatterns) {
        expect(content).not.toMatch(pattern);
      }
    });
  }

  it("getPublicDemoSummary required phrases are present on /demo", () => {
    const summary = getPublicDemoSummary();
    const demoPage = readFileSync(
      path.join(process.cwd(), "src/components/pitch-deck/PublicDemoPage.tsx"),
      "utf8",
    );
    expect(demoPage).toContain("AI Growth Staff for the Modern Athlete");
    expect(demoPage).toContain("{summary.headline}");
    expect(demoPage).toContain("The athlete trains. Athlete Houze runs the growth engine.");
    expect(demoPage).toContain("getPublicDemoSummary");
    expect(summary.proofLine).toContain("Effort becomes proof");
    expect(summary.trustLine).toBe("Momentum, not magic.");
  });
});

describe("Sprint 10 · privacy/secrets regression", () => {
  it("deployment docs still avoid secrets and guarantee language", () => {
    const operationalDocs = [
      "DEPLOYMENT_CHECKLIST.md",
      "ENVIRONMENT.md",
      "ROLLBACK_PLAN.md",
    ];
    for (const file of operationalDocs) {
      const content = readFileSync(path.join(docsDir, file), "utf8");
      expect(content).not.toMatch(/postgresql:\/\/[^\s]*:[^\s]*@/);
      expect(content).not.toMatch(/\bsk-[a-zA-Z0-9]{20,}\b/);
      expect(content.toLowerCase()).not.toMatch(/guaranteed scholarship/);
    }
  });

  it("pitch-deck summary modules do not embed env secrets", () => {
    const summary = getInvestorProofSummaryStatic();
    const demo = getPublicDemoSummary();
    const serialized = JSON.stringify({ summary, demo });
    expect(serialized).not.toMatch(/postgresql:\/\//);
    expect(serialized).not.toMatch(/\bsk-[a-zA-Z0-9]{10,}\b/);
  });
});
