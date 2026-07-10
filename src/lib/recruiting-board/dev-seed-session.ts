import "server-only";

import {
  computeTargetReviewFlags,
  buildTargetId,
} from "./safety-gates";
import {
  createSession,
  loadSession,
  markSessionCompleted,
  saveSession,
} from "./session-store";
import type {
  MissingProofItem,
  OutreachDraft,
  ParsedWeeklyPackage,
  PathwaySummary,
  RecruitingBoardSession,
  RecruitingIntakeInput,
  RecruitingTarget,
} from "./types";
import { DEV_DEMO_ATHLETE_ID_PREFIX } from "./types";

export const DEV_DEMO_SESSION_NOTE =
  "DEV DEMO SESSION — placeholder schools and copy only. No real coaches or private contact info.";

export const DEV_DEMO_INTAKE: RecruitingIntakeInput = {
  athleteId: `${DEV_DEMO_ATHLETE_ID_PREFIX}recruiting-board`,
  athleteNameOptional: "Demo Athlete",
  position: "WR",
  gradYear: "2027",
  currentLevel: "high_school",
  desiredLevels: ["college_fcs", "college_d2"],
  statesRegions: ["TX", "OK"],
  countryPreference: "US",
  footballType: "tackle",
  radiusMiles: 250,
  urgency: "medium",
  notes: DEV_DEMO_SESSION_NOTE,
};

const PLACEHOLDER_ORG_NAMES = [
  "Demo State University",
  "Sample FCS Program",
  "Placeholder Community College",
  "Example Valley University",
  "Mock Prairie College",
  "Demo Metro University",
  "Sample Gulf Coast College",
  "Placeholder Hill Country U",
  "Example Lakeside College",
  "Mock Border University",
  "Demo Red River College",
  "Sample Pine Ridge University",
  "Placeholder Canyon College",
  "Example Timberline U",
  "Mock Sunbelt College",
  "Demo Crossroads University",
  "Sample Horizon College",
  "Placeholder Summit U",
  "Example Trailhead College",
  "Mock Riverbend University",
  "Demo Northfield College",
  "Sample Westwind University",
  "Placeholder Eastgate College",
  "Example Southline U",
  "Mock Clearview College",
] as const;

type BestTargetProfile = {
  verificationStatus: string;
  contactPriority: string;
  isFallback: boolean;
  recheckAfter: string;
  opportunityLevel: string;
};

const BEST_25_PROFILES: BestTargetProfile[] = [
  ...Array.from({ length: 10 }, () => ({
    verificationStatus: "verified_current",
    contactPriority: "primary",
    isFallback: false,
    recheckAfter: "2099-06-01T00:00:00.000Z",
    opportunityLevel: "college_fcs",
  })),
  {
    verificationStatus: "fallback_only",
    contactPriority: "secondary",
    isFallback: true,
    recheckAfter: "2099-06-01T00:00:00.000Z",
    opportunityLevel: "college_fcs",
  },
  {
    verificationStatus: "fallback_only",
    contactPriority: "secondary",
    isFallback: true,
    recheckAfter: "2099-06-01T00:00:00.000Z",
    opportunityLevel: "college_d2",
  },
  {
    verificationStatus: "fallback_only",
    contactPriority: "secondary",
    isFallback: true,
    recheckAfter: "2099-06-01T00:00:00.000Z",
    opportunityLevel: "college_d2",
  },
  {
    verificationStatus: "manual_review",
    contactPriority: "review",
    isFallback: false,
    recheckAfter: "2099-06-01T00:00:00.000Z",
    opportunityLevel: "college_fcs",
  },
  {
    verificationStatus: "manual_review",
    contactPriority: "review",
    isFallback: false,
    recheckAfter: "2099-06-01T00:00:00.000Z",
    opportunityLevel: "college_fcs",
  },
  {
    verificationStatus: "manual_review",
    contactPriority: "do_not_use",
    isFallback: false,
    recheckAfter: "2099-06-01T00:00:00.000Z",
    opportunityLevel: "college_d2",
  },
  {
    verificationStatus: "manual_review",
    contactPriority: "review",
    isFallback: false,
    recheckAfter: "2099-06-01T00:00:00.000Z",
    opportunityLevel: "college_d2",
  },
  {
    verificationStatus: "needs_recheck",
    contactPriority: "primary",
    isFallback: false,
    recheckAfter: "2020-01-01T00:00:00.000Z",
    opportunityLevel: "college_fcs",
  },
  {
    verificationStatus: "needs_recheck",
    contactPriority: "primary",
    isFallback: false,
    recheckAfter: "2019-06-01T00:00:00.000Z",
    opportunityLevel: "college_fcs",
  },
  {
    verificationStatus: "needs_recheck",
    contactPriority: "secondary",
    isFallback: false,
    recheckAfter: "2021-03-01T00:00:00.000Z",
    opportunityLevel: "college_d2",
  },
  {
    verificationStatus: "verified_current",
    contactPriority: "primary",
    isFallback: false,
    recheckAfter: "2018-01-01T00:00:00.000Z",
    opportunityLevel: "college_d2",
  },
  {
    verificationStatus: "verified_current",
    contactPriority: "secondary",
    isFallback: false,
    recheckAfter: "2099-06-01T00:00:00.000Z",
    opportunityLevel: "college_fcs",
  },
  {
    verificationStatus: "verified_current",
    contactPriority: "secondary",
    isFallback: false,
    recheckAfter: "2099-06-01T00:00:00.000Z",
    opportunityLevel: "college_d2",
  },
  {
    verificationStatus: "verified_current",
    contactPriority: "primary",
    isFallback: false,
    recheckAfter: "2099-06-01T00:00:00.000Z",
    opportunityLevel: "college_fcs",
  },
  {
    verificationStatus: "verified_current",
    contactPriority: "secondary",
    isFallback: false,
    recheckAfter: "2099-06-01T00:00:00.000Z",
    opportunityLevel: "college_d2",
  },
];

function placeholderOrgName(index: number): string {
  if (index < PLACEHOLDER_ORG_NAMES.length) {
    return PLACEHOLDER_ORG_NAMES[index]!;
  }
  return `Placeholder Program ${index + 1}`;
}

function placeholderOrgId(rank: number): string {
  return `demo-org-${String(rank).padStart(3, "0")}`;
}

function placeholderContactUrl(rank: number): string {
  return `https://example.edu/demo/recruiting/program-${rank}`;
}

function buildTarget(
  athleteId: string,
  rank: number,
  tier: "best_25" | "additional_75",
  profile: BestTargetProfile,
): RecruitingTarget {
  const organizationId = placeholderOrgId(rank);
  const target: RecruitingTarget = {
    id: buildTargetId(organizationId, rank),
    athleteId,
    organizationId,
    organizationName: placeholderOrgName(rank - 1),
    opportunityLevel: profile.opportunityLevel,
    bestContactPathType: "staff_directory",
    bestContactUrl: placeholderContactUrl(rank),
    verificationStatus: profile.verificationStatus,
    contactPriority: profile.contactPriority,
    recheckAfter: profile.recheckAfter,
    nextAction: "Open the public staff page and confirm it matches this program.",
    warnings:
      profile.isFallback || profile.verificationStatus === "fallback_only"
        ? "General program path — confirm fit before outreach."
        : "",
    missingProof: rank <= 3 ? "Public film link" : "",
    targetTier: tier,
    targetRank: rank,
    pathwayType: "tackle",
    isFallback: profile.isFallback,
    whyThisTarget: "Demo placeholder target for product walkthrough.",
    expansionTier: rank <= 12 ? "nearby_fit" : "expanded_fit",
    fitReason: "Placeholder fit summary for demo board.",
    whyRecommended: "Included for recruiting board UI demonstration only.",
    riskWarning:
      profile.verificationStatus === "manual_review"
        ? "Needs a human review before you trust this path."
        : "",
    reviewFlags: [],
  };
  target.reviewFlags = computeTargetReviewFlags(target);
  return target;
}

function buildAdditionalTarget(athleteId: string, rank: number): RecruitingTarget {
  return buildTarget(athleteId, rank, "additional_75", {
    verificationStatus: rank % 5 === 0 ? "needs_recheck" : "verified_current",
    contactPriority: "secondary",
    isFallback: rank % 11 === 0,
    recheckAfter: rank % 5 === 0 ? "2020-01-01T00:00:00.000Z" : "2099-06-01T00:00:00.000Z",
    opportunityLevel: rank % 2 === 0 ? "college_d2" : "college_fcs",
  });
}

function buildOutreachDrafts(athleteId: string): OutreachDraft[] {
  return Array.from({ length: 5 }, (_, index) => {
    const rank = index + 1;
    const organizationName = placeholderOrgName(index);
    return {
      id: `dev-draft-${rank}`,
      athleteId,
      organizationName,
      draftSubject: `Demo interest note — ${organizationName}`,
      draftBody:
        "Hello,\n\nThis is a demo recruiting draft for copy-and-edit only. " +
        "It is not sent automatically and does not include private contact details.\n\n" +
        "Demo Athlete\nClass of 2027 | WR",
      followUpDays: 7,
      warnings: "Draft for human review only — not sent automatically.",
      draftOnly: true,
    };
  });
}

function buildMissingProof(athleteId: string): MissingProofItem[] {
  return [
    {
      athleteId,
      proofItem: "Public game or training film link",
      priority: "high",
      notes: "Add a link you are comfortable sharing publicly.",
    },
    {
      athleteId,
      proofItem: "Athlete profile or resume link",
      priority: "medium",
      notes: "Use a public profile page, not private contact info.",
    },
    {
      athleteId,
      proofItem: "Recent measurables or stats summary",
      priority: "medium",
      notes: "Keep this to public recruiting info only.",
    },
  ];
}

function buildPathwaySummary(athleteId: string, pkg: ParsedWeeklyPackage): PathwaySummary {
  const fallbackCount = pkg.best25Targets.filter(
    (target) => target.isFallback || target.reviewFlags.includes("fallback_only"),
  ).length;

  return {
    athleteId,
    best25Count: pkg.best25Targets.length,
    additional75Count: pkg.additional75Targets.length,
    fallbackCount,
    nearbyCount: 12,
    remoteCount: 8,
    internationalCount: 0,
    flagAlternatives: 0,
    tackleAlternatives: pkg.best25Targets.length + pkg.additional75Targets.length,
    collegeAlternatives: pkg.additional75Targets.length,
    proofGaps: String(pkg.missingProof.length),
    summary:
      "Dev demo package with 25 top targets, 75 additional targets, and placeholder outreach copy.",
  };
}

export function buildDevSeedWeeklyPackage(
  athleteId = DEV_DEMO_INTAKE.athleteId,
  now = new Date(),
): ParsedWeeklyPackage {
  const best25Targets = BEST_25_PROFILES.map((profile, index) =>
    buildTarget(athleteId, index + 1, "best_25", profile),
  );
  const additional75Targets = Array.from({ length: 75 }, (_, index) =>
    buildAdditionalTarget(athleteId, index + 26),
  );
  const outreachDrafts = buildOutreachDrafts(athleteId);
  const missingProof = buildMissingProof(athleteId);

  const pkg: ParsedWeeklyPackage = {
    parsedAt: now.toISOString(),
    best25Targets,
    additional75Targets,
    outreachDrafts,
    missingProof,
    pathwaySummary: null,
    targetExpansionReportMd:
      "# Dev demo expansion report\n\nPlaceholder markdown for recruiting board demos.",
    readmeWeeklyUseMd:
      "# Dev demo weekly package\n\nCopy drafts manually. Nothing is sent from this demo session.",
  };

  pkg.pathwaySummary = buildPathwaySummary(athleteId, pkg);
  return pkg;
}

export function isDevDemoRecruitingSession(session: Pick<RecruitingBoardSession, "isDevDemo" | "intake">): boolean {
  return session.isDevDemo === true || session.intake.athleteId.startsWith(DEV_DEMO_ATHLETE_ID_PREFIX);
}

export function assertDevSeedPackageSafe(pkg: ParsedWeeklyPackage): void {
  const serialized = JSON.stringify(pkg);
  const bannedPatterns = [
    /@[\w.-]+\.\w+/i,
    /mailto:/i,
    /tel:/i,
    /sms:/i,
    /\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/,
    /guaranteed scholarship/i,
  ];

  for (const pattern of bannedPatterns) {
    if (pattern.test(serialized)) {
      throw new Error(`Dev seed package contains unsafe content: ${pattern}`);
    }
  }

  if (pkg.best25Targets.length !== 25) {
    throw new Error(`Expected 25 best targets, got ${pkg.best25Targets.length}`);
  }
  if (pkg.additional75Targets.length !== 75) {
    throw new Error(`Expected 75 additional targets, got ${pkg.additional75Targets.length}`);
  }
  if (pkg.outreachDrafts.length !== 5) {
    throw new Error(`Expected 5 outreach drafts, got ${pkg.outreachDrafts.length}`);
  }
  if (pkg.missingProof.length !== 3) {
    throw new Error(`Expected 3 proof gaps, got ${pkg.missingProof.length}`);
  }

  const manualReviewCount = pkg.best25Targets.filter((target) =>
    target.reviewFlags.includes("needs_manual_review"),
  ).length;
  if (manualReviewCount !== 4) {
    throw new Error(`Expected 4 manual review targets, got ${manualReviewCount}`);
  }

  const fallbackCount = pkg.best25Targets.filter((target) =>
    target.reviewFlags.includes("fallback_only"),
  ).length;
  if (fallbackCount < 3) {
    throw new Error(`Expected fallback examples in best 25, got ${fallbackCount}`);
  }

  const staleCount = pkg.best25Targets.filter((target) => target.reviewFlags.includes("stale")).length;
  if (staleCount < 4) {
    throw new Error(`Expected stale examples in best 25, got ${staleCount}`);
  }

  for (const draft of pkg.outreachDrafts) {
    if (draft.draftOnly !== true) {
      throw new Error("Outreach drafts must remain copy-only.");
    }
  }
}

export async function createDevSeedRecruitingBoardSession(
  intake: RecruitingIntakeInput = DEV_DEMO_INTAKE,
): Promise<RecruitingBoardSession> {
  const pkg = buildDevSeedWeeklyPackage(intake.athleteId);
  assertDevSeedPackageSafe(pkg);

  const session = await createSession(
    {
      ...intake,
      notes: intake.notes?.trim() ? intake.notes : DEV_DEMO_SESSION_NOTE,
    },
    { sourceType: "dev_seed" },
  );

  const completed = await markSessionCompleted(session.id, pkg);
  if (!completed) {
    throw new Error("Could not mark dev seed session as completed.");
  }

  completed.isDevDemo = true;
  completed.jobLog.push(
    `[${new Date().toISOString()}] dev-seed: created placeholder recruiting board demo package`,
  );
  await saveSession(completed);

  const saved = await loadSession(completed.id);
  if (!saved) {
    throw new Error("Dev seed session was not persisted.");
  }
  return saved;
}
