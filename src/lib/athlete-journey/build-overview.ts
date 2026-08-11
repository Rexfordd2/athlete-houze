import {
  decideJourneyRecruitingEffects,
  isEdgeAllowed,
  pickPrimaryDecision,
} from "./decide-cross-system";
import {
  JOURNEY_DOMAIN_ONBOARDING,
  allJourneyDomains,
  journeyDomainLabel,
} from "./domains";
import { isEvidencePassportAllowlisted } from "./projections";
import { pickActiveLabExperiment } from "./strategy-lab";
import type {
  JourneyDecideInput,
  JourneyDomainState,
  JourneyOverview,
  JourneyPosture,
} from "./types";

function earliestReview(dates: Array<string | null | undefined>): string | null {
  const valid = dates.filter((d): d is string => Boolean(d)).sort();
  return valid[0] ?? null;
}

/**
 * Compose Journey overview for `/dashboard/journey`.
 * Empty domains use onboarding copy — never fake zero scores.
 */
export function buildJourneyOverview(input: JourneyDecideInput): JourneyOverview {
  const audience = input.audience ?? "athlete_self";
  const athleteId = input.athleteId;
  const observations = input.observations ?? [];
  const barriers = input.barriers ?? [];
  const trends = input.trends ?? [];
  const evidence = input.evidence ?? [];
  const labExperiments =
    input.labExperiments ??
    [];

  const decisions = decideJourneyRecruitingEffects({
    ...input,
    labExperiments,
    audience,
  });
  const primary = pickPrimaryDecision(decisions);
  const floorClear = !decisions.some(
    (d) => d.posture === "floor" && d.whatChanged !== "no_change",
  );
  const edgeAllowed = isEdgeAllowed(decisions);

  const domainsWithData = new Set<string>();
  for (const o of observations) domainsWithData.add(o.domain);
  for (const b of barriers) domainsWithData.add(b.domain);
  for (const t of trends) {
    if (t.sampleCount > 0 && t.direction !== "insufficient_data") {
      domainsWithData.add(t.domain);
    }
  }
  for (const e of evidence) {
    if (e.domain) domainsWithData.add(e.domain);
  }

  const domainStates: JourneyDomainState[] = allJourneyDomains().map((domain) => {
    const hasData = domainsWithData.has(domain);
    const related = decisions.find((d) => d.domain === domain);
    return {
      domain,
      label: journeyDomainLabel(domain),
      hasData,
      onboardingHint: JOURNEY_DOMAIN_ONBOARDING[domain],
      postureHint: hasData
        ? ((related?.posture as JourneyPosture | undefined) ?? "unknown")
        : "unknown",
      summary: hasData
        ? related?.whatChanged ??
          `${journeyDomainLabel(domain)} has evidence on file.`
        : JOURNEY_DOMAIN_ONBOARDING[domain],
    };
  });

  const strengths = observations
    .filter(
      (o) =>
        (o.source === "coach" || o.source === "trainer" || (o.confidenceScore ?? 0) >= 0.7) &&
        o.domain !== "recovery_availability" &&
        o.domain !== "academic_life_stability",
    )
    .slice(0, 4)
    .map((o) => ({
      domain: o.domain,
      label: journeyDomainLabel(o.domain),
      summary:
        o.interpretation ??
        o.valueText ??
        (o.valueNumber != null
          ? `${o.attributeKey ?? "metric"}: ${o.valueNumber}`
          : "Documented strength signal"),
    }));

  // Deduplicate strengths by domain keeping first
  const seenStrength = new Set<string>();
  const uniqueStrengths = strengths.filter((s) => {
    if (seenStrength.has(s.domain)) return false;
    seenStrength.add(s.domain);
    return true;
  });

  const gapDecision =
    decisions.find((d) => d.posture === "gap") ??
    decisions.find((d) => d.posture === "floor" && d.whatChanged !== "no_change");

  const meaningfulTrendChanges = trends
    .filter((t) => t.direction === "up" || t.direction === "down")
    .filter((t) => t.sampleCount >= 2)
    .map((t) => ({
      domain: t.domain,
      label: journeyDomainLabel(t.domain),
      direction: t.direction,
      summary: `${journeyDomainLabel(t.domain)} trend ${t.direction}${
        t.scoreDelta != null ? ` (Δ ${t.scoreDelta})` : ""
      } · n=${t.sampleCount}`,
    }));

  const openBarriers = barriers
    .filter((b) => b.status === "open" || b.status === "mitigating")
    .map((b) => ({
      id: b.id,
      domain: b.domain,
      title: b.title,
      visibility: b.visibility,
      notCommitmentEvidence: true as const,
    }));

  const activeExperiment = pickActiveLabExperiment(labExperiments);

  const supportNeeded = decisions
    .filter((d) => d.posture === "floor" || d.actionOwner === "guardian" || d.actionOwner === "trainer")
    .slice(0, 4)
    .map((d) => ({
      owner: d.actionOwner,
      summary: d.recommendedAction,
    }));

  const recruitingLinkedActions = decisions.filter(
    (d) =>
      d.recruitingEffect.effectKey !== "none" && d.whatChanged !== "no_change",
  );

  const evidenceView = evidence.map((e) => ({
    id: e.id,
    title: e.title,
    summary: e.summary ?? "",
    visibility: e.visibility,
    approvalStatus: e.approvalStatus,
    passportShareSafe: isEvidencePassportAllowlisted(e),
  }));

  const nextReview = earliestReview([
    primary?.reviewDate,
    activeExperiment?.reviewDate,
    ...decisions.map((d) => d.reviewDate),
  ]);

  const hasAnyData =
    observations.length > 0 ||
    barriers.length > 0 ||
    meaningfulTrendChanges.length > 0 ||
    evidence.length > 0 ||
    labExperiments.length > 0 ||
    recruitingLinkedActions.length > 0;

  let posture: JourneyOverview["posture"] = "onboarding";
  if (hasAnyData) {
    if (decisions.some((d) => d.posture === "floor" && d.whatChanged !== "no_change")) {
      posture = "floor";
    } else if (decisions.some((d) => d.posture === "gap")) {
      posture = "gap";
    } else if (decisions.some((d) => d.posture === "edge") || edgeAllowed) {
      posture = "edge";
    } else {
      posture = "gap";
    }
  }

  return {
    athleteId,
    audience,
    posture,
    strengths: uniqueStrengths,
    primaryLimitingFactor: gapDecision
      ? {
          domain: gapDecision.domain,
          label: journeyDomainLabel(gapDecision.domain),
          summary: gapDecision.whatChanged,
        }
      : null,
    meaningfulTrendChanges,
    barriers: openBarriers,
    activeExperiment,
    supportNeeded,
    recruitingLinkedActions,
    evidence: evidenceView,
    nextReview,
    domainStates,
    decisions,
    primaryDecision: primary,
    edgeAllowed,
    floorClear,
    explanations: {
      thisChangedBecause:
        primary?.thisChangedBecause ??
        (hasAnyData
          ? "Journey signals are available, but no primary rule fired yet."
          : "No Journey evidence yet — start with film status or one domain observation."),
      thisAffectsRecruitingBoardBy:
        primary?.thisAffectsRecruitingBoardBy ??
        "Recruiting Board package is unchanged until proof or verification actions complete.",
      yourNextActionIs:
        primary?.yourNextActionIs ??
        "Open Recruiting Board intake or add your first domain observation.",
    },
  };
}
