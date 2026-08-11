import type { AthleteGraphDomain } from "@/db/schema/athlete-graph";
import { filterDecisionsForAudience } from "./projections";
import type {
  JourneyActionOwner,
  JourneyBoardSignals,
  JourneyCrossSystemDecision,
  JourneyDecideInput,
  JourneyDecisionConfidence,
  JourneyRecruitingEffect,
  JourneyRuleId,
} from "./types";

const SPEED_KEYS = new Set(["forty_yard_s", "ten_yard_s", "flying_ten_s"]);

const FLOOR_BARRIER_DOMAINS: ReadonlySet<AthleteGraphDomain> = new Set([
  "academic_life_stability",
  "recovery_availability",
  "mindset_behavior",
  "opportunity_identity",
]);

const SURFACE_ORDER: JourneyRuleId[] = [
  "barrier_before_commitment_interpretation",
  "recovery_decline_workload_not_commitment",
  "academic_risk_family_support",
  "missing_full_game_film_recruiting_action",
  "outreach_no_reply_target_message_review",
  "coach_verification_updates_passport_evidence",
  "verified_speed_improvement_passport_candidate",
  "strategy_lab_edge_active",
  "insufficient_trend_no_effect",
];

function addDays(now: Date, days: number): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function effect(
  partial: Omit<JourneyRecruitingEffect, "mutatesBoardPackage" | "touchesCommitment"> & {
    touchesCommitment?: boolean;
  },
): JourneyRecruitingEffect {
  return {
    ...partial,
    mutatesBoardPackage: false,
    touchesCommitment: partial.touchesCommitment === true,
  };
}

function decision(partial: Omit<
  JourneyCrossSystemDecision,
  "thisChangedBecause" | "thisAffectsRecruitingBoardBy" | "yourNextActionIs"
> & {
  thisChangedBecause?: string;
  thisAffectsRecruitingBoardBy?: string;
  yourNextActionIs?: string;
}): JourneyCrossSystemDecision {
  return {
    ...partial,
    thisChangedBecause: partial.thisChangedBecause ?? partial.whatChanged,
    thisAffectsRecruitingBoardBy:
      partial.thisAffectsRecruitingBoardBy ?? partial.recruitingEffect.description,
    yourNextActionIs: partial.yourNextActionIs ?? partial.recommendedAction,
  };
}

function fingerprint(parts: string[]): string {
  return parts.filter(Boolean).join("|").slice(0, 120);
}

function isCollegeBound(levels: string[] | undefined): boolean {
  if (!levels || levels.length === 0) return false;
  return levels.some((l) => {
    const v = l.toLowerCase();
    return (
      v.includes("d1") ||
      v.includes("d2") ||
      v.includes("d3") ||
      v.includes("naia") ||
      v.includes("juco") ||
      v.includes("college") ||
      v.includes("ncaa")
    );
  });
}

function hasFloorBlockers(input: JourneyDecideInput, emitted: JourneyCrossSystemDecision[]): boolean {
  return emitted.some((d) => d.posture === "floor" && d.whatChanged !== "no_change");
}

/**
 * Deterministic Journey ↔ Recruiting cross-system decisions (R1–R7 + Lab).
 * Never mutates board packages. Never invents commitment from recovery/barriers.
 */
export function decideJourneyRecruitingEffects(
  input: JourneyDecideInput,
): JourneyCrossSystemDecision[] {
  const now = input.now ?? new Date();
  const athleteId = input.athleteId;
  const observations = input.observations ?? [];
  const barriers = (input.barriers ?? []).filter(
    (b) => b.status === "open" || b.status === "mitigating",
  );
  const trends = input.trends ?? [];
  const board: JourneyBoardSignals = input.board ?? {};
  const audience = input.audience ?? "athlete_self";

  const out: JourneyCrossSystemDecision[] = [];

  // R7 — barriers before commitment interpretation
  const floorBarriers = barriers.filter((b) => FLOOR_BARRIER_DOMAINS.has(b.domain));
  if (floorBarriers.length > 0 && board.interpretingCommitment !== false) {
    const top = floorBarriers[0]!;
    const owner: JourneyActionOwner =
      top.domain === "academic_life_stability"
        ? input.isYouth
          ? "guardian"
          : "athlete"
        : top.domain === "recovery_availability"
          ? "trainer"
          : "athlete";
    out.push(
      decision({
        decisionId: fingerprint([
          "barrier_before_commitment_interpretation",
          athleteId,
          top.id,
        ]),
        ruleId: "barrier_before_commitment_interpretation",
        domain: top.domain,
        posture: "floor",
        whatChanged:
          "Open barrier must be investigated before commitment or engagement interpretation.",
        evidence: {
          kind: "barrier",
          refs: [{ entityType: "athlete_domain_barriers", entityId: top.id }],
          summary: top.title,
        },
        confidence: "high",
        whyItMatters:
          "Barriers explain pauses. Treating them as commitment evidence creates false pipeline stories.",
        recruitingEffect: effect({
          effectKey: "barrier_investigate",
          description:
            "Pause commitment/engagement interpretation until the barrier is mitigated.",
          mayEnqueueProgressiveAsk: true,
          mayBindAutopilotAction: false,
          mayProposePassportPromotion: false,
        }),
        recommendedAction: `Investigate barrier: ${top.title}. Keep it marked not_commitment_evidence.`,
        actionOwner: owner,
        reviewDate: addDays(now, 7),
        visibility:
          top.domain === "academic_life_stability" || top.domain === "mindset_behavior"
            ? "athlete_and_guardian"
            : top.visibility,
        thisChangedBecause: `An open barrier (${top.title}) is active.`,
        thisAffectsRecruitingBoardBy:
          "Do not interpret recruiting commitment from this barrier — resolve support first.",
        yourNextActionIs: `Work with your ${owner} to mitigate: ${top.title}.`,
      }),
    );
  }

  // R3 — recovery decline → workload only
  const recoveryDown = trends.find(
    (t) =>
      t.domain === "recovery_availability" &&
      t.direction === "down" &&
      t.sampleCount >= 2,
  );
  const recoveryInsufficient = trends.find(
    (t) =>
      t.domain === "recovery_availability" &&
      t.direction === "insufficient_data",
  );
  if (recoveryDown) {
    out.push(
      decision({
        decisionId: fingerprint([
          "recovery_decline_workload_not_commitment",
          athleteId,
          recoveryDown.id,
        ]),
        ruleId: "recovery_decline_workload_not_commitment",
        domain: "recovery_availability",
        posture: "floor",
        whatChanged:
          "Recovery/availability signals declined; workload guidance should adjust.",
        evidence: {
          kind: "trend",
          refs: [{ entityType: "athlete_domain_trends", entityId: recoveryDown.id }],
          summary: `Recovery trend down (n=${recoveryDown.sampleCount})`,
        },
        confidence: recoveryDown.sampleCount >= 3 ? "high" : "medium",
        whyItMatters:
          "Protecting availability keeps training and film work sustainable. This is not a recruiting commitment change.",
        recruitingEffect: effect({
          effectKey: "workload_guidance",
          description:
            "Suggest Autopilot recovery/load guidance only — never commitment or LOI signals.",
          mayEnqueueProgressiveAsk: true,
          mayBindAutopilotAction: true,
          mayProposePassportPromotion: false,
          touchesCommitment: false,
        }),
        recommendedAction:
          "Adjust workload with your trainer; optional journey-context note on availability.",
        actionOwner: "trainer",
        reviewDate: addDays(now, 7),
        visibility: "support_team",
        thisChangedBecause: "Recovery trend moved down with enough samples to trust.",
        thisAffectsRecruitingBoardBy:
          "Slow outreach volume if needed — does not change school commitment status.",
        yourNextActionIs: "Review recovery workload with your trainer this week.",
      }),
    );
  } else if (recoveryInsufficient) {
    out.push(
      decision({
        decisionId: fingerprint([
          "insufficient_trend_no_effect",
          athleteId,
          recoveryInsufficient.id,
        ]),
        ruleId: "insufficient_trend_no_effect",
        domain: "recovery_availability",
        posture: "floor",
        whatChanged: "no_change",
        evidence: {
          kind: "trend",
          refs: [
            {
              entityType: "athlete_domain_trends",
              entityId: recoveryInsufficient.id,
            },
          ],
          summary: "Recovery trend insufficient_data",
        },
        confidence: "insufficient_data",
        whyItMatters: "We do not invent recovery changes without enough samples.",
        recruitingEffect: effect({
          effectKey: "none",
          description: "No board or commitment effect.",
          mayEnqueueProgressiveAsk: false,
          mayBindAutopilotAction: false,
          mayProposePassportPromotion: false,
        }),
        recommendedAction: "Add another availability observation before drawing trends.",
        actionOwner: "athlete",
        reviewDate: addDays(now, 14),
        visibility: "support_team",
      }),
    );
  }

  // R4 — academic risk
  const academicBarrier = barriers.find((b) => b.domain === "academic_life_stability");
  const collegeBound = isCollegeBound(board.desiredLevels);
  const academicRisk =
    collegeBound &&
    (input.gpaBandRisk === true ||
      Boolean(academicBarrier) ||
      (input.transcriptPending === true && board.schoolSelectedForOutreach === true));
  if (academicRisk) {
    const floor = Boolean(academicBarrier);
    out.push(
      decision({
        decisionId: fingerprint([
          "academic_risk_family_support",
          athleteId,
          academicBarrier?.id ?? "gpa",
        ]),
        ruleId: "academic_risk_family_support",
        domain: "academic_life_stability",
        posture: floor ? "floor" : "gap",
        whatChanged: "Academic readiness risk affects honest school conversations.",
        evidence: {
          kind: academicBarrier ? "barrier" : "observation",
          refs: academicBarrier
            ? [
                {
                  entityType: "athlete_domain_barriers",
                  entityId: academicBarrier.id,
                },
              ]
            : [],
          summary: academicBarrier?.title ?? "GPA / transcript readiness risk",
        },
        confidence: academicBarrier ? "high" : "medium",
        whyItMatters:
          "Academic and family support actions keep recruiting talk honest for selective programs.",
        recruitingEffect: effect({
          effectKey: "academic_support",
          description:
            "Gate selective outreach honesty; enqueue academic_fit / guardian asks.",
          mayEnqueueProgressiveAsk: true,
          mayBindAutopilotAction: false,
          mayProposePassportPromotion: false,
        }),
        recommendedAction: input.isYouth
          ? "Update GPA band or transcript status with guardian review."
          : "Update GPA band or transcript status before selective outreach claims.",
        actionOwner: input.isYouth ? "guardian" : "athlete",
        reviewDate: addDays(now, 7),
        visibility: "athlete_and_guardian",
        thisChangedBecause: academicBarrier
          ? `Open academic barrier: ${academicBarrier.title}.`
          : "College targets selected with academic readiness risk.",
        thisAffectsRecruitingBoardBy:
          "Keep academic claims honest on drafts; do not overstate eligibility.",
        yourNextActionIs: input.isYouth
          ? "Sit with a guardian and confirm GPA band or transcript status."
          : "Confirm GPA band or transcript status before the next outreach wave.",
      }),
    );
  }

  // R2 — missing film
  const filmMissing =
    input.filmStatus === "no_film" ||
    board.missingFilm === true ||
    board.highProofFilm === true ||
    board.proofGapNextAction === true;
  if (filmMissing) {
    const conf: JourneyDecisionConfidence =
      board.missingFilm || board.highProofFilm ? "high" : "medium";
    out.push(
      decision({
        decisionId: fingerprint([
          "missing_full_game_film_recruiting_action",
          athleteId,
          input.filmStatus ?? "unset",
        ]),
        ruleId: "missing_full_game_film_recruiting_action",
        domain: "opportunity_identity",
        posture: "gap",
        whatChanged:
          "Full-game (or agreed film standard) still missing for credible outreach.",
        evidence: {
          kind: "board_signal",
          refs: [],
          summary: board.highProofFilm
            ? "Board high-priority film proof gap"
            : `film_status=${input.filmStatus ?? "unset"}`,
        },
        confidence: conf,
        whyItMatters:
          "Coaches evaluate game film. Drafts that claim film-ready without a public link overstate readiness.",
        recruitingEffect: effect({
          effectKey: "proof_action",
          description: "Aligns with Recruiting Board proof_gap / recruiting_proof ask.",
          mayEnqueueProgressiveAsk: true,
          mayBindAutopilotAction: false,
          mayProposePassportPromotion: false,
        }),
        recommendedAction:
          "Capture film status and add a public film link on your weekly plan.",
        actionOwner: "athlete",
        reviewDate: addDays(now, 3),
        visibility: "support_team",
        thisChangedBecause: "Film proof is still missing or incomplete.",
        thisAffectsRecruitingBoardBy:
          "Surfaces as a proof gap before credible outreach drafts.",
        yourNextActionIs: "Add missing proof: public film (or explicit film status).",
      }),
    );
  }

  // R6 — outreach no reply
  const contacted = board.contactedManuallyCount ?? 0;
  const replies = board.positiveReplyCount ?? 0;
  if (contacted >= 3 && replies === 0 && floorBarriers.length === 0) {
    out.push(
      decision({
        decisionId: fingerprint([
          "outreach_no_reply_target_message_review",
          athleteId,
          String(contacted),
        ]),
        ruleId: "outreach_no_reply_target_message_review",
        domain: "opportunity_identity",
        secondaryDomains: ["mindset_behavior"],
        posture: "gap",
        whatChanged:
          "Consistent outreach with no replies — review targets and message quality.",
        evidence: {
          kind: "board_signal",
          refs: [],
          summary: `${contacted} contacted, ${replies} positive replies logged`,
        },
        confidence: "medium",
        whyItMatters:
          "No-reply streaks often mean proof, fit list, or message mismatch — not a final verdict on the athlete.",
        recruitingEffect: effect({
          effectKey: "target_review",
          description:
            "Review College Fit shortlist and personalize drafts — never auto-send.",
          mayEnqueueProgressiveAsk: false,
          mayBindAutopilotAction: false,
          mayProposePassportPromotion: false,
        }),
        recommendedAction:
          "Open shortlist + draft center; revise targets and message hooks.",
        actionOwner: "athlete",
        reviewDate: addDays(now, 7),
        visibility: "support_team",
        thisChangedBecause: `You logged ${contacted} contacts with no positive replies.`,
        thisAffectsRecruitingBoardBy:
          "Suggests target and message review — does not unlock automated send.",
        yourNextActionIs: "Review your shortlist and personalize the next draft.",
      }),
    );
    // companion message_review description is in primary effect text
  }

  // R5 — coach verification
  const coachObs = observations.filter(
    (o) =>
      (o.source === "coach" || o.source === "trainer") &&
      (o.visibility === "coach_relevant" || o.visibility === "support_team"),
  );
  const selfVerifiedRejected = observations.some(
    (o) =>
      o.source === "athlete_self" &&
      /verified/i.test(o.valueText ?? o.interpretation ?? ""),
  );
  if (
    (board.coachVerificationNeeded || board.sharePromotionRequested) &&
    coachObs.length > 0 &&
    !selfVerifiedRejected
  ) {
    const top = coachObs[0]!;
    out.push(
      decision({
        decisionId: fingerprint([
          "coach_verification_updates_passport_evidence",
          athleteId,
          top.id,
        ]),
        ruleId: "coach_verification_updates_passport_evidence",
        domain: top.domain,
        posture: "gap",
        whatChanged:
          "Coach/trainer verified athletic claim; Passport evidence candidate may be updated.",
        evidence: {
          kind: "observation",
          refs: [{ entityType: "athlete_observations", entityId: top.id }],
          summary: top.interpretation ?? top.attributeKey ?? "Coach confirmation",
        },
        confidence: "high",
        whyItMatters:
          "Coach-relevant confirmation separates self-report from shareable proof — not a scholarship endorsement.",
        recruitingEffect: effect({
          effectKey: "passport_evidence_candidate",
          description:
            "Propose Passport promotion after approval — never auto-approve.",
          mayEnqueueProgressiveAsk: false,
          mayBindAutopilotAction: false,
          mayProposePassportPromotion: true,
        }),
        recommendedAction:
          "Route verified claim through Passport review; keep outreach draft-only.",
        actionOwner: top.source === "trainer" ? "trainer" : "coach",
        reviewDate: addDays(now, 14),
        visibility: "coach_relevant",
        thisChangedBecause: "A coach or trainer recorded a confirmation.",
        thisAffectsRecruitingBoardBy:
          "Credible athletic claims may be used in drafts only after verification.",
        yourNextActionIs: "Request Passport evidence review for the verified claim.",
      }),
    );
  } else if (
    (board.coachVerificationNeeded || board.sharePromotionRequested) &&
    coachObs.length === 0
  ) {
    out.push(
      decision({
        decisionId: fingerprint([
          "coach_verification_updates_passport_evidence",
          athleteId,
          "pending",
        ]),
        ruleId: "coach_verification_updates_passport_evidence",
        domain: "physical_capacity",
        posture: "gap",
        whatChanged: "Coach verification still needed before share-safe athletic claims.",
        evidence: {
          kind: "enrichment",
          refs: [],
          summary: "coach_verification_needed",
        },
        confidence: "medium",
        whyItMatters: "Self-marked verified claims are rejected for Passport.",
        recruitingEffect: effect({
          effectKey: "coach_verify",
          description: "Enqueue coach verification before share promotion.",
          mayEnqueueProgressiveAsk: true,
          mayBindAutopilotAction: false,
          mayProposePassportPromotion: false,
        }),
        recommendedAction: "Ask a coach or trainer to confirm the athletic claim.",
        actionOwner: "coach",
        reviewDate: addDays(now, 14),
        visibility: "coach_relevant",
      }),
    );
  }

  // R1 — verified speed improvement
  const speedObs = observations
    .filter(
      (o) =>
        o.domain === "physical_capacity" &&
        o.attributeKey &&
        SPEED_KEYS.has(o.attributeKey) &&
        o.valueNumber != null,
    )
    .sort(
      (a, b) =>
        new Date(a.observedAt).getTime() - new Date(b.observedAt).getTime(),
    );
  const speedTrend = trends.find(
    (t) =>
      t.domain === "physical_capacity" &&
      t.attributeKey &&
      SPEED_KEYS.has(t.attributeKey) &&
      t.direction === "up" &&
      t.sampleCount >= 2,
  );
  const verifiedSources = speedObs.filter((o) =>
    ["coach", "trainer", "imported"].includes(o.source),
  );
  if (verifiedSources.length >= 2 && speedTrend) {
    const latest = verifiedSources[verifiedSources.length - 1]!;
    const earlier = verifiedSources[0]!;
    // faster time = lower number for forty
    const improved =
      latest.valueNumber != null &&
      earlier.valueNumber != null &&
      latest.valueNumber < earlier.valueNumber;
    if (improved) {
      const floorClear = !hasFloorBlockers(input, out);
      out.push(
        decision({
          decisionId: fingerprint([
            "verified_speed_improvement_passport_candidate",
            athleteId,
            latest.id,
          ]),
          ruleId: "verified_speed_improvement_passport_candidate",
          domain: "physical_capacity",
          posture: floorClear ? "edge" : "gap",
          whatChanged:
            "Verified speed measurable improved vs prior confirmed sample.",
          evidence: {
            kind: "observation",
            refs: [
              { entityType: "athlete_observations", entityId: earlier.id },
              { entityType: "athlete_observations", entityId: latest.id },
              { entityType: "athlete_domain_trends", entityId: speedTrend.id },
            ],
            summary: `${earlier.attributeKey}: ${earlier.valueNumber} → ${latest.valueNumber}`,
          },
          confidence: "high",
          whyItMatters:
            "Confirmed athletic evidence can strengthen share-safe proof after review — it does not guarantee offers.",
          recruitingEffect: effect({
            effectKey: "passport_evidence_candidate",
            description:
              "Draft Passport proof candidate from verified speed — approval required.",
            mayEnqueueProgressiveAsk: false,
            mayBindAutopilotAction: false,
            mayProposePassportPromotion: true,
          }),
          recommendedAction:
            "Create Graph evidence and request Passport approval for the speed proof.",
          actionOwner: latest.source === "trainer" ? "trainer" : "coach",
          reviewDate: addDays(now, 14),
          visibility: "support_team",
          thisChangedBecause:
            "Coach/trainer-confirmed speed samples improved with an upward trend.",
          thisAffectsRecruitingBoardBy:
            "May support honest athletic claims in drafts after Passport approval.",
          yourNextActionIs: "Submit the verified speed proof for Passport review.",
        }),
      );
    }
  }

  // Lab active edge (only when floor clear)
  const floorClear = !hasFloorBlockers(input, out);
  const gapCount = out.filter((d) => d.posture === "gap").length;
  const edgeAllowed = floorClear && gapCount <= 1;
  const activeLab = (input.labExperiments ?? []).find(
    (e) => e.status === "in_progress" || e.status === "planned",
  );
  if (activeLab && edgeAllowed) {
    out.push(
      decision({
        decisionId: fingerprint([
          "strategy_lab_edge_active",
          athleteId,
          activeLab.experimentId,
        ]),
        ruleId: "strategy_lab_edge_active",
        domain: activeLab.dominantStrength.domain,
        posture: "edge",
        whatChanged: `Strategy Lab experiment active: ${activeLab.variationTested.summary}`,
        evidence: {
          kind: "engagement",
          refs: activeLab.evidence.refs,
          summary: activeLab.dominantStrength.label,
        },
        confidence: activeLab.confidence,
        whyItMatters:
          "Edge work expands a dominant strength through one controlled variation — not automatic recruiting leverage.",
        recruitingEffect: effect({
          effectKey: "identity_narrative",
          description: activeLab.recruitingEffect.description,
          mayEnqueueProgressiveAsk: false,
          mayBindAutopilotAction: true,
          mayProposePassportPromotion: activeLab.evidence.passportEligible,
        }),
        recommendedAction:
          activeLab.nextExperiment?.recommendedAction ??
          "Log the experiment result and capture the lesson.",
        actionOwner: activeLab.actionOwner,
        reviewDate: activeLab.reviewDate,
        visibility: activeLab.visibility,
        thisChangedBecause: `Active experiment on ${activeLab.dominantStrength.label}.`,
        thisAffectsRecruitingBoardBy:
          "May refine identity narrative after verified results — never auto-sends outreach.",
        yourNextActionIs:
          activeLab.nextExperiment?.recommendedAction ??
          "Complete this week's variation and log the result.",
      }),
    );
  }

  const sorted = [...out].sort((a, b) => {
    const ai = SURFACE_ORDER.indexOf(a.ruleId);
    const bi = SURFACE_ORDER.indexOf(b.ruleId);
    return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
  });

  return filterDecisionsForAudience(sorted, audience);
}

export function pickPrimaryDecision(
  decisions: readonly JourneyCrossSystemDecision[],
): JourneyCrossSystemDecision | null {
  const actionable = decisions.filter((d) => d.whatChanged !== "no_change");
  return actionable[0] ?? decisions[0] ?? null;
}

export function isEdgeAllowed(decisions: readonly JourneyCrossSystemDecision[]): boolean {
  const floors = decisions.some(
    (d) => d.posture === "floor" && d.whatChanged !== "no_change",
  );
  const gaps = decisions.filter((d) => d.posture === "gap").length;
  return !floors && gaps <= 1;
}
