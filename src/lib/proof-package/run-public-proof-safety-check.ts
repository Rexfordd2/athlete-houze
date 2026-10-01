import { containsUnsafePii, hasUnsafeGuaranteeLanguage } from "@/lib/demo/types";
import { containsSecretLeak } from "@/lib/deployment";
import {
  buildEvidenceFromData,
  getInvestorProofSummaryStatic,
  getPublicDemoSummary,
} from "@/lib/pitch-deck";
import { DEMO_COHORT_KEY } from "@/lib/pilot-proof/types";
import type { PublicProofSafetyCheckResult } from "./types";

const DEMO_WALKTHROUGH_MARKERS = [
  /demo walkthrough/i,
  /demo-seeded/i,
  /walkthrough only/i,
  /not real traction/i,
];

const FAKE_TRACTION_PATTERNS = [
  /\$\d{3,}/,
  /1000\+ athletes/i,
  /\d+\+ customers/i,
  /confirmed revenue:\s*\$/i,
];

function lineLooksLikeDemoWalkthrough(line: string): boolean {
  return DEMO_WALKTHROUGH_MARKERS.some((pattern) => pattern.test(line));
}

function summaryHasBannedClaims(summary: Record<string, unknown>): string[] {
  const blockers: string[] = [];
  const serialized = JSON.stringify(summary);
  if (hasUnsafeGuaranteeLanguage(serialized)) {
    blockers.push("Summary contains banned guarantee language");
  }
  return blockers;
}

export function runPublicProofSafetyCheck(): PublicProofSafetyCheckResult {
  const blockers: string[] = [];
  const warnings: string[] = [];

  const demoSummary = getPublicDemoSummary();
  if (!demoSummary.headline.includes("The AI Growth Staff for the Modern Athlete")) {
    blockers.push("Public demo summary missing deck thesis headline");
  }
  if (!demoSummary.trustLine.includes("Momentum, not magic")) {
    blockers.push("Public demo summary missing trust line");
  }
  if (!demoSummary.moatLine.includes("Athlete Graph")) {
    blockers.push("Public demo summary missing Athlete Graph moat line");
  }

  const staticSummary = getInvestorProofSummaryStatic();
  blockers.push(...summaryHasBannedClaims(staticSummary as unknown as Record<string, unknown>));

  for (const proof of staticSummary.currentProof) {
    if (lineLooksLikeDemoWalkthrough(proof)) {
      blockers.push("Static currentProof contains demo walkthrough data");
    }
    if (FAKE_TRACTION_PATTERNS.some((pattern) => pattern.test(proof))) {
      blockers.push("Static currentProof may contain fabricated traction metrics");
    }
  }

  if (staticSummary.demoWalkthroughData?.length) {
    for (const item of staticSummary.demoWalkthroughData) {
      if (staticSummary.currentProof.includes(item)) {
        blockers.push("demoWalkthroughData item appears in currentProof");
      }
    }
  }

  const demoEvidence = buildEvidenceFromData(
    {
      cohort: {
        id: "cohort-demo",
        cohortKey: DEMO_COHORT_KEY,
        name: "Founding Athlete Demo Cohort",
        description: "Demo launch cohort",
        status: "active",
        targetAthleteCount: 25,
        enrolledAthleteCount: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      counts: { enrolledAthletes: 1, activeEvents: 0, foundingPackages: 0, sponsorReadinessRecords: 0 },
      assessmentEvents: [],
      registrations: [{ id: "r1", eventId: "e1", athleteId: "a1", prospectName: null, sport: null, graduationYear: null, status: "registered", source: "demo-seed", createdAt: new Date().toISOString() }],
      foundingPackages: [],
      sponsorReadinessRecords: [],
      latestMetrics: null,
      conversionFunnel: { interested: 0, registered: 1, attended: 0, assessmentCompleted: 0, passportPublished: 0, shareLinkCreated: 0, sponsorReady: 0, packageActiveOrCompleted: 0 },
      missingProofItems: [],
      investorProofSummary: { headline: "", wedgeStage: "", proofHighlights: [], revenueNote: "", pipelineNote: "" },
    } as never,
    null,
  );

  for (const proof of demoEvidence.currentProof) {
    if (lineLooksLikeDemoWalkthrough(proof)) {
      blockers.push("Demo pilot evidence leaked into currentProof");
    }
  }
  if (!demoEvidence.demoWalkthroughData?.length) {
    warnings.push("Demo pilot fixture did not produce demoWalkthroughData bucket");
  }

  const serialized = JSON.stringify({ demoSummary, staticSummary });
  if (containsSecretLeak(serialized)) {
    blockers.push("Proof safety payload contains secret-like values");
  }
  if (containsUnsafePii(serialized)) {
    blockers.push("Proof safety payload contains raw PII");
  }

  const status =
    blockers.length > 0 ? "fail" : warnings.length > 0 ? "warn" : "pass";

  return {
    status,
    blockers,
    warnings,
    checkedAt: new Date().toISOString(),
  };
}
