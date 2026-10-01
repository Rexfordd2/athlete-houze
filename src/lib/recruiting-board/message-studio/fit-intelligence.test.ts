import { describe, expect, it } from "vitest";
import { buildAthleteMessageContext, buildTargetMessageContext } from "./context";
import { buildRecruitFitBrief } from "./fit-intelligence";
import { buildClaimLedger } from "./claim-ledger";
import { resolveCampaignSnapshot } from "./campaign";
import {
  buildRecruiterQuickView,
  evaluateRecruiterReadability,
  scoreMessageQuality,
} from "./message-quality";
import type { RecruitingTarget } from "../types";
import type { RecruitingMessageRecord } from "./types";
import { createEmptyReviewChecklist } from "./types";

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "t1",
    athleteId: "a1",
    organizationId: "o1",
    organizationName: "State University",
    opportunityLevel: "college_d2",
    bestContactPathType: "recruiting_questionnaire",
    bestContactUrl: "https://example.edu/recruit",
    verificationStatus: "verified",
    contactPriority: "high",
    recheckAfter: "",
    nextAction: "complete_questionnaire",
    warnings: "",
    missingProof: "",
    targetTier: "best",
    targetRank: 1,
    pathwayType: "direct",
    isFallback: false,
    whyThisTarget: "Verified Division II program matching requested level.",
    expansionTier: "nearby_fit",
    fitReason: "Nearby D2 program with verified questionnaire path.",
    whyRecommended: "Strong starting fit for D2 WR.",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

function makeMessage(
  overrides: Partial<RecruitingMessageRecord> = {},
): RecruitingMessageRecord {
  const now = new Date().toISOString();
  return {
    id: "m1",
    athleteId: "a1",
    recruitingSessionId: "s1",
    targetId: "t1",
    sourceOutreachDraftId: null,
    organizationId: null,
    organizationName: "State University",
    subject: "",
    body: "",
    greeting: "",
    closing: "",
    status: "writing",
    destinationType: "verified_questionnaire",
    destinationReference: "https://example.edu/recruit",
    currentVersion: 1,
    versionToken: "tok",
    checklist: createEmptyReviewChecklist(),
    composerSections: {},
    outcomeNotes: "",
    createdAt: now,
    updatedAt: now,
    lastEditedByUserId: null,
    copiedAt: null,
    manuallySentAt: null,
    followUpDueAt: null,
    parentReviewRequired: false,
    parentReviewStatus: "not_required",
    athleteApprovedAt: null,
    archivedAt: null,
    isPracticeDraft: false,
    ...overrides,
  };
}

describe("fit intelligence", () => {
  it("marks D2 WR with matching level as promising or strong evidence fit", () => {
    const athlete = buildAthleteMessageContext({
      athleteId: "a1",
      athleteNameOptional: "Alex WR",
      position: "WR",
      gradYear: "2027",
      currentLevel: "HS",
      desiredLevels: ["college_d2"],
      statesRegions: ["CA"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "steady",
      academicGpaOptional: "3.4",
      filmLinkOptional: "https://example.com/film",
      notes: "Prefer Air Raid / West Coast style offense",
    });
    const target = buildTargetMessageContext(makeTarget());
    const brief = buildRecruitFitBrief({ athlete, target });
    expect(brief.hardConstraintStatus).not.toBe("fail");
    expect(["strong_evidence_fit", "promising_fit"]).toContain(brief.fitTier);
    expect(brief.topFitReasons.length).toBeGreaterThan(0);
    expect(brief.claimsNotAllowed.some((c) => /roster/i.test(c))).toBe(true);
    expect(brief.evidenceGaps.some((g) => /scheme/i.test(g))).toBe(true);
  });

  it("fails hard constraint when desired level conflicts", () => {
    const athlete = buildAthleteMessageContext({
      athleteId: "a1",
      position: "RB",
      gradYear: "2026",
      currentLevel: "HS",
      desiredLevels: ["college_d1"],
      statesRegions: ["TX"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "steady",
    });
    const brief = buildRecruitFitBrief({
      athlete,
      target: buildTargetMessageContext(
        makeTarget({ opportunityLevel: "naia", whyThisTarget: "NAIA development path." }),
      ),
    });
    expect(brief.hardConstraintStatus).toBe("fail");
    expect(brief.fitTier).toBe("not_currently_supported");
    expect(brief.overallFitScore).toBeLessThanOrEqual(25);
  });

  it("acknowledges limited evidence without inventing fit", () => {
    const athlete = buildAthleteMessageContext({
      athleteId: "a1",
      position: "DB",
      gradYear: "2028",
      currentLevel: "HS",
      desiredLevels: [],
      statesRegions: [],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "steady",
    });
    const brief = buildRecruitFitBrief({
      athlete,
      target: buildTargetMessageContext(
        makeTarget({
          whyThisTarget: "",
          fitReason: "",
          whyRecommended: "",
          opportunityLevel: "cccaa",
        }),
      ),
    });
    expect(brief.fitTier).toBe("possible_fit_research_first");
    expect(brief.insufficientEvidenceMessage).toMatch(/not yet have enough verified/i);
  });
});

describe("claim ledger", () => {
  it("maps identity sentences to evidence and blocks guarantees", () => {
    const athlete = buildAthleteMessageContext({
      athleteId: "a1",
      athleteNameOptional: "Jordan Lee",
      position: "WR",
      gradYear: "2027",
      currentLevel: "HS",
      desiredLevels: ["college_d2"],
      statesRegions: ["CA"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "steady",
      filmLinkOptional: "https://example.com/film",
    });
    const target = buildTargetMessageContext(makeTarget());
    const ledger = buildClaimLedger({
      subject: "Jordan Lee | 2027 WR | CA | Film",
      body: "I am a 2027 wide receiver from California. Your staff guaranteed me a scholarship.",
      athlete,
      target,
    });
    expect(ledger.factsUsedReadable.some((f) => /Jordan|2027|WR|CA|Film/i.test(f))).toBe(
      true,
    );
    expect(ledger.blockedSentences.length).toBeGreaterThan(0);
  });

  it("rejects an invented numeric claim even when the sentence names a real school", () => {
    const athlete = buildAthleteMessageContext({
      athleteId: "a1",
      athleteNameOptional: "Jordan Lee",
      position: "WR",
      gradYear: "2027",
      currentLevel: "HS",
      desiredLevels: ["college_d2"],
      statesRegions: ["CA"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "steady",
    });
    const target = buildTargetMessageContext(makeTarget());
    const ledger = buildClaimLedger({
      subject: "Interest in State University",
      body: "I ran a 4.3 second 40 at State University camp last summer.",
      athlete,
      target,
    });
    expect(ledger.unsupportedSentences.some((s) => /4\.3/.test(s))).toBe(true);
    expect(ledger.claims.every((c) => c.verified === false)).toBe(true);
    expect(
      ledger.claims.some(
        (c) => c.safetyStatus === "unsupported" && /4\.3/.test(c.sentence),
      ),
    ).toBe(true);
  });

  it("does not mark identity-only sentences as verified evidence", () => {
    const athlete = buildAthleteMessageContext({
      athleteId: "a1",
      athleteNameOptional: "Jordan Lee",
      position: "WR",
      gradYear: "2027",
      currentLevel: "HS",
      desiredLevels: ["college_d2"],
      statesRegions: ["CA"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "steady",
    });
    const ledger = buildClaimLedger({
      subject: "Jordan Lee",
      body: "My name is Jordan Lee.",
      athlete,
      target: buildTargetMessageContext(makeTarget()),
    });
    const identity = ledger.claims.find((c) => /Jordan Lee/.test(c.sentence));
    expect(identity?.verified).toBe(false);
    expect(identity?.safetyStatus).toBe("athlete_supplied");
  });
});

describe("message quality and recruiter scan", () => {
  it("scores school-specific messages higher than generic templates", () => {
    const athlete = buildAthleteMessageContext({
      athleteId: "a1",
      athleteNameOptional: "Jordan Lee",
      position: "WR",
      gradYear: "2027",
      currentLevel: "HS",
      desiredLevels: ["college_d2"],
      statesRegions: ["CA"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "steady",
      filmLinkOptional: "https://example.com/film",
      academicGpaOptional: "3.4",
    });
    const target = buildTargetMessageContext(makeTarget());
    const fit = buildRecruitFitBrief({ athlete, target });
    const specific = scoreMessageQuality({
      subject: "Jordan Lee | 2027 WR | CA | Film",
      body: [
        "Hello State University Football Staff,",
        "My name is Jordan Lee. I am a 2027 WR from CA.",
        "I am reaching out because Verified Division II program matching requested level.",
        "Film: https://example.com/film",
        "Would you be willing to evaluate my film?",
      ].join("\n\n"),
      athlete,
      target,
      fit,
    });
    const generic = scoreMessageQuality({
      subject: "Recruiting interest",
      body: "Hello, I want to play college football. Please let me know.",
      athlete,
      target,
      fit,
    });
    expect(specific.overall).toBeGreaterThan(generic.overall);
    expect(generic.massTemplateWarning).toBe(true);

    const view = buildRecruiterQuickView({
      subject: specific.dimensions[0] ? "Jordan Lee | 2027 WR | CA | Film" : "",
      body: [
        "My name is Jordan Lee. I am a 2027 WR from CA.",
        "I am reaching out because Verified Division II program matching requested level.",
        "Film: https://example.com/film",
        "Would you be willing to evaluate my film?",
      ].join("\n\n"),
      athlete,
      target,
      fit,
    });
    const evalResult = evaluateRecruiterReadability(view);
    expect(evalResult.graduationYearVisible).toBe(true);
    expect(evalResult.positionVisible).toBe(true);
    expect(evalResult.filmVisible).toBe(true);
  });
});

describe("campaign stages", () => {
  it("does not offer follow-up until sent manually", () => {
    const snap = resolveCampaignSnapshot({
      message: makeMessage({ status: "writing" }),
      hasOfficialQuestionnaire: true,
    });
    expect(snap.stages.find((s) => s.stage === "initial_introduction")?.available).toBe(
      true,
    );
    expect(snap.stages.find((s) => s.stage === "first_follow_up")?.available).toBe(false);
  });

  it("suggests follow-up after manual send with enough delay", () => {
    const sentAt = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString();
    const snap = resolveCampaignSnapshot({
      message: makeMessage({
        status: "sent_manually",
        manuallySentAt: sentAt,
      }),
      hasOfficialQuestionnaire: true,
    });
    expect(snap.stages.find((s) => s.stage === "first_follow_up")?.available).toBe(true);
    expect(snap.avoidContact).toBe(false);
  });

  it("blocks campaign when do_not_use", () => {
    const snap = resolveCampaignSnapshot({
      message: makeMessage({ status: "do_not_use" }),
      hasOfficialQuestionnaire: true,
      doNotUse: true,
    });
    expect(snap.avoidContact).toBe(true);
    expect(snap.stages.every((s) => !s.available)).toBe(true);
  });
});
