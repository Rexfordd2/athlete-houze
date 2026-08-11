import { describe, expect, it } from "vitest";
import {
  assertRecoveryDoesNotTouchCommitment,
  buildJourneyOverview,
  canStartLabExperiment,
  createStrategyLabExperiment,
  decideJourneyRecruitingEffects,
  deriveLabClaimLevel,
  isEvidencePassportAllowlisted,
  labExperimentToEvidenceMetadata,
  listLabExperimentsFromEvidence,
  pickActiveLabExperiment,
  projectPublicJourneyCard,
  projectRecruiterJourneyView,
  transitionLabExperiment,
  allJourneyDomains,
  journeyDomainLabel,
} from "./index";
import type {
  JourneyBarrierSignal,
  JourneyDecideInput,
  JourneyObservationSignal,
  JourneyTrendSignal,
} from "./types";

const ATHLETE = "00000000-0000-4000-8000-000000000001";

function obs(
  partial: Partial<JourneyObservationSignal> &
    Pick<JourneyObservationSignal, "id" | "domain" | "source">,
): JourneyObservationSignal {
  return {
    athleteId: ATHLETE,
    visibility: "support_team",
    observedAt: "2026-07-01T00:00:00.000Z",
    ...partial,
  };
}

function barrier(
  partial: Partial<JourneyBarrierSignal> & Pick<JourneyBarrierSignal, "id" | "domain" | "title">,
): JourneyBarrierSignal {
  return {
    athleteId: ATHLETE,
    status: "open",
    visibility: "athlete_and_guardian",
    notCommitmentEvidence: true,
    ...partial,
  };
}

function trend(
  partial: Partial<JourneyTrendSignal> &
    Pick<JourneyTrendSignal, "id" | "domain" | "direction" | "sampleCount">,
): JourneyTrendSignal {
  return {
    athleteId: ATHLETE,
    visibility: "support_team",
    ...partial,
  };
}

describe("athlete journey domains", () => {
  it("covers all eight domains with labels and onboarding (no zero scores)", () => {
    const domains = allJourneyDomains();
    expect(domains).toHaveLength(8);
    const overview = buildJourneyOverview({ athleteId: ATHLETE });
    expect(overview.posture).toBe("onboarding");
    expect(overview.domainStates).toHaveLength(8);
    for (const d of overview.domainStates) {
      expect(d.hasData).toBe(false);
      expect(d.onboardingHint.length).toBeGreaterThan(20);
      expect(d.summary).not.toMatch(/\b0\b.*score/i);
      expect(journeyDomainLabel(d.domain)).toBeTruthy();
    }
  });
});

describe("cross-domain decision rules", () => {
  it("fires missing film gap with board signal", () => {
    const decisions = decideJourneyRecruitingEffects({
      athleteId: ATHLETE,
      filmStatus: "no_film",
      board: { highProofFilm: true },
    });
    expect(decisions.some((d) => d.ruleId === "missing_full_game_film_recruiting_action")).toBe(
      true,
    );
    const film = decisions.find(
      (d) => d.ruleId === "missing_full_game_film_recruiting_action",
    )!;
    expect(film.recruitingEffect.effectKey).toBe("proof_action");
    expect(film.recruitingEffect.mutatesBoardPackage).toBe(false);
    expect(film.yourNextActionIs.length).toBeGreaterThan(0);
  });

  it("recovery decline adjusts workload and never touches commitment", () => {
    const decisions = decideJourneyRecruitingEffects({
      athleteId: ATHLETE,
      trends: [
        trend({
          id: "t-rec",
          domain: "recovery_availability",
          direction: "down",
          sampleCount: 3,
        }),
      ],
      board: { interpretingCommitment: true },
    });
    const recovery = decisions.find(
      (d) => d.ruleId === "recovery_decline_workload_not_commitment",
    )!;
    expect(recovery.recruitingEffect.effectKey).toBe("workload_guidance");
    expect(recovery.recruitingEffect.touchesCommitment).toBe(false);
    expect(assertRecoveryDoesNotTouchCommitment(recovery)).toBe(true);
  });

  it("insufficient recovery trend emits no_change", () => {
    const decisions = decideJourneyRecruitingEffects({
      athleteId: ATHLETE,
      trends: [
        trend({
          id: "t-ins",
          domain: "recovery_availability",
          direction: "insufficient_data",
          sampleCount: 1,
        }),
      ],
    });
    const d = decisions.find((x) => x.ruleId === "insufficient_trend_no_effect");
    expect(d?.whatChanged).toBe("no_change");
    expect(d?.recruitingEffect.effectKey).toBe("none");
  });

  it("academic risk creates family-support action", () => {
    const decisions = decideJourneyRecruitingEffects({
      athleteId: ATHLETE,
      isYouth: true,
      gpaBandRisk: true,
      board: { desiredLevels: ["D1 FBS"], schoolSelectedForOutreach: true },
      barriers: [
        barrier({
          id: "b-acad",
          domain: "academic_life_stability",
          title: "Transcript pending",
        }),
      ],
    });
    const academic = decisions.find((d) => d.ruleId === "academic_risk_family_support")!;
    expect(academic.recruitingEffect.effectKey).toBe("academic_support");
    expect(academic.actionOwner).toBe("guardian");
    expect(academic.visibility).toBe("athlete_and_guardian");
  });

  it("coach verification proposes passport candidate; self-verify rejected path pending", () => {
    const withCoach = decideJourneyRecruitingEffects({
      athleteId: ATHLETE,
      board: { sharePromotionRequested: true, coachVerificationNeeded: true },
      observations: [
        obs({
          id: "o1",
          domain: "physical_capacity",
          source: "coach",
          visibility: "coach_relevant",
          interpretation: "Forty confirmed 4.55",
          attributeKey: "forty_yard_s",
          valueNumber: 4.55,
        }),
      ],
    });
    expect(
      withCoach.some((d) => d.ruleId === "coach_verification_updates_passport_evidence"),
    ).toBe(true);
    expect(
      withCoach.find((d) => d.ruleId === "coach_verification_updates_passport_evidence")
        ?.recruitingEffect.mayProposePassportPromotion,
    ).toBe(true);

    const pending = decideJourneyRecruitingEffects({
      athleteId: ATHLETE,
      board: { coachVerificationNeeded: true },
    });
    expect(
      pending.find((d) => d.ruleId === "coach_verification_updates_passport_evidence")
        ?.recruitingEffect.effectKey,
    ).toBe("coach_verify");
  });

  it("no-response outreach triggers target and message review", () => {
    const decisions = decideJourneyRecruitingEffects({
      athleteId: ATHLETE,
      board: { contactedManuallyCount: 4, positiveReplyCount: 0 },
    });
    const d = decisions.find(
      (x) => x.ruleId === "outreach_no_reply_target_message_review",
    )!;
    expect(d.recruitingEffect.effectKey).toBe("target_review");
    expect(d.thisAffectsRecruitingBoardBy).toMatch(/review/i);
  });

  it("barriers block commitment interpretation", () => {
    const decisions = decideJourneyRecruitingEffects({
      athleteId: ATHLETE,
      board: { interpretingCommitment: true },
      barriers: [
        barrier({
          id: "b1",
          domain: "recovery_availability",
          title: "Availability limited this week",
          visibility: "support_team",
        }),
      ],
    });
    const d = decisions.find(
      (x) => x.ruleId === "barrier_before_commitment_interpretation",
    )!;
    expect(d.recruitingEffect.effectKey).toBe("barrier_investigate");
    expect(d.posture).toBe("floor");
  });

  it("verified speed improvement proposes passport candidate", () => {
    const decisions = decideJourneyRecruitingEffects({
      athleteId: ATHLETE,
      observations: [
        obs({
          id: "s1",
          domain: "physical_capacity",
          source: "trainer",
          attributeKey: "forty_yard_s",
          valueNumber: 4.7,
          observedAt: "2026-06-01T00:00:00.000Z",
        }),
        obs({
          id: "s2",
          domain: "physical_capacity",
          source: "coach",
          attributeKey: "forty_yard_s",
          valueNumber: 4.55,
          observedAt: "2026-07-01T00:00:00.000Z",
        }),
      ],
      trends: [
        trend({
          id: "st",
          domain: "physical_capacity",
          attributeKey: "forty_yard_s",
          direction: "up",
          sampleCount: 2,
        }),
      ],
    });
    expect(
      decisions.some((d) => d.ruleId === "verified_speed_improvement_passport_candidate"),
    ).toBe(true);
  });
});

describe("visibility and passport allowlist", () => {
  it("filters decisions for coach audience (no academic private barriers)", () => {
    const decisions = decideJourneyRecruitingEffects({
      athleteId: ATHLETE,
      audience: "coach",
      isYouth: true,
      gpaBandRisk: true,
      board: { desiredLevels: ["D1"] },
      barriers: [
        barrier({
          id: "b-acad",
          domain: "academic_life_stability",
          title: "GPA risk",
        }),
      ],
    });
    expect(
      decisions.every((d) => d.visibility !== "athlete_and_guardian"),
    ).toBe(true);
  });

  it("passport allowlist requires share_safe + approved", () => {
    expect(
      isEvidencePassportAllowlisted({
        visibility: "support_team",
        approvalStatus: "approved",
        archivedAt: null,
      }),
    ).toBe(false);
    expect(
      isEvidencePassportAllowlisted({
        visibility: "share_safe_passport",
        approvalStatus: "draft",
        archivedAt: null,
      }),
    ).toBe(false);
    expect(
      isEvidencePassportAllowlisted({
        visibility: "share_safe_passport",
        approvalStatus: "approved",
        archivedAt: null,
      }),
    ).toBe(true);
  });

  it("recruiter and public projections hide recovery/family detail", () => {
    const overview = buildJourneyOverview({
      athleteId: ATHLETE,
      trends: [
        trend({
          id: "t-rec",
          domain: "recovery_availability",
          direction: "down",
          sampleCount: 3,
        }),
      ],
      evidence: [
        {
          id: "e1",
          athleteId: ATHLETE,
          domain: "physical_capacity",
          visibility: "share_safe_passport",
          kind: "metric",
          title: "Verified forty",
          approvalStatus: "approved",
          archivedAt: null,
        },
        {
          id: "e2",
          athleteId: ATHLETE,
          domain: "recovery_availability",
          visibility: "support_team",
          kind: "note",
          title: "Sleep log private",
          approvalStatus: "draft",
          archivedAt: null,
        },
      ],
    });
    const recruiter = projectRecruiterJourneyView(overview);
    expect(recruiter.evidenceTitles).toEqual(["Verified forty"]);
    expect(recruiter.omittedRestrictedDomains).toContain("recovery_availability");
    const pub = projectPublicJourneyCard(overview);
    expect(pub.shareSafeConclusions).toContain("Verified forty");
    expect(pub.nextActionPublic).toMatch(/hidden|share-safe|Private/i);
  });
});

describe("strategy lab lifecycle", () => {
  it("blocks lab start when floor active; allows when clear", () => {
    const floorDecisions = decideJourneyRecruitingEffects({
      athleteId: ATHLETE,
      trends: [
        trend({
          id: "t-rec",
          domain: "recovery_availability",
          direction: "down",
          sampleCount: 3,
        }),
      ],
    });
    expect(canStartLabExperiment(floorDecisions).allowed).toBe(false);

    const clear = decideJourneyRecruitingEffects({ athleteId: ATHLETE });
    expect(canStartLabExperiment(clear).allowed).toBe(true);
  });

  it("creates, starts, and completes experiment with evidence metadata", () => {
    let exp = createStrategyLabExperiment({
      experimentId: "exp-1",
      athleteId: ATHLETE,
      dominantStrength: {
        label: "Separation on digs",
        domain: "sport_skill_iq",
        whyDominant: "Coach notes stem timing",
        claimLevel: deriveLabClaimLevel({ coachOrTrainerConfirmed: true }),
      },
      competitiveContext: {
        position: "WR",
        currentLevel: "high_school",
      },
      variationTested: {
        catalogKey: "stem_variation",
        summary: "Alternate stem before break",
        domainFocus: "sport_skill_iq",
        trainingOrGame: "training",
        constraints: [],
      },
      athleteReasoning: "Create early separation vs press.",
    });
    expect(exp.status).toBe("planned");
    expect(exp.evidence.passportEligible).toBe(false);

    exp = transitionLabExperiment(exp, { status: "in_progress" });
    expect(exp.status).toBe("in_progress");

    exp = transitionLabExperiment(exp, {
      status: "completed",
      result: { outcome: "improved", summary: "Won two reps with new stem." },
      lesson: "Stem variation works vs press in training.",
      evidenceRefs: [{ entityType: "athlete_graph_evidence", entityId: "ev-1" }],
      evidenceSummary: "Training clip note",
      approvalStatus: "approved",
    });
    // verified claim + approved still needs share_safe visibility path
    expect(exp.lesson).toContain("Stem");
    expect(exp.nextExperiment).not.toBeNull();

    const meta = labExperimentToEvidenceMetadata(exp);
    const parsed = listLabExperimentsFromEvidence([
      {
        id: "ev-lab",
        athleteId: ATHLETE,
        domain: "sport_skill_iq",
        visibility: "support_team",
        kind: "other",
        title: "Lab experiment",
        approvalStatus: "draft",
        metadata: meta,
      },
    ]);
    expect(parsed[0]?.experimentId).toBe("exp-1");
    expect(parsed[0]?.status).toBe("completed");
    // Active picker only returns planned/in_progress
    expect(pickActiveLabExperiment(parsed)).toBeNull();
    expect(
      pickActiveLabExperiment([
        { ...parsed[0]!, status: "in_progress" },
      ])?.experimentId,
    ).toBe("exp-1");
  });
});

describe("overview explanations", () => {
  it("surfaces because / board effect / next action copy", () => {
    const input: JourneyDecideInput = {
      athleteId: ATHLETE,
      filmStatus: "no_film",
      board: { missingFilm: true },
    };
    const overview = buildJourneyOverview(input);
    expect(overview.explanations.thisChangedBecause.length).toBeGreaterThan(0);
    expect(overview.explanations.thisAffectsRecruitingBoardBy.length).toBeGreaterThan(0);
    expect(overview.explanations.yourNextActionIs.length).toBeGreaterThan(0);
    expect(overview.primaryLimitingFactor?.domain).toBe("opportunity_identity");
  });
});
