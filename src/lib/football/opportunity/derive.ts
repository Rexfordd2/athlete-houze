import { isSafeHttpUrl } from "@/lib/recruiting-board/safety-gates";

export const POSITION_OPPORTUNITY_STATUSES = [
  "unknown",
  "possible",
  "evidence_present",
  "strong_evidence",
  "direct_recruiting_signal",
] as const;

export type PositionOpportunityStatus = (typeof POSITION_OPPORTUNITY_STATUSES)[number];

export const POSITION_OPPORTUNITY_EVIDENCE_KINDS = [
  "official_current_roster",
  "class_year_distribution",
  "verified_graduating_departures",
  "verified_transfer_departures",
  "verified_transfer_additions",
  "recruiting_class_commitments",
  "official_recruiting_statement",
  "official_questionnaire",
  "athlete_recorded_film_info_request",
  "verified_coach_interaction",
  "roster_count",
] as const;

export type PositionOpportunityEvidenceKind =
  (typeof POSITION_OPPORTUNITY_EVIDENCE_KINDS)[number];

export type PositionOpportunityEvidence = {
  athleteId: string | null;
  sessionId: string | null;
  organizationId: string;
  organizationName: string;
  evidenceKind: PositionOpportunityEvidenceKind;
  detail: string;
  sourceTitle: string | null;
  sourceUrl: string | null;
  verified: boolean;
  lastVerifiedAt: string | null;
};

export type PositionOpportunityResult = {
  status: PositionOpportunityStatus;
  explanation: string;
  evidenceUsed: Array<{
    kind: PositionOpportunityEvidenceKind;
    source: string | null;
    lastVerifiedAt: string | null;
    verified: boolean;
  }>;
  missingInformation: string[];
  sourceLinks: string[];
};

const DIRECT_SIGNAL_KINDS: PositionOpportunityEvidenceKind[] = [
  "athlete_recorded_film_info_request",
  "verified_coach_interaction",
  "official_questionnaire",
];

const STRONG_KINDS: PositionOpportunityEvidenceKind[] = [
  "official_recruiting_statement",
  "verified_graduating_departures",
  "verified_transfer_departures",
];

const CONTEXT_KINDS: PositionOpportunityEvidenceKind[] = [
  "class_year_distribution",
  "verified_transfer_additions",
  "recruiting_class_commitments",
  "official_current_roster",
];

export function derivePositionOpportunity(
  evidence: PositionOpportunityEvidence[],
): PositionOpportunityResult {
  const sourceLinks = [
    ...new Set(
      evidence
        .map((row) => row.sourceUrl)
        .filter((url): url is string => Boolean(url && isSafeHttpUrl(url))),
    ),
  ];
  const evidenceUsed = evidence.map((row) => ({
    kind: row.evidenceKind,
    source: row.sourceTitle || row.sourceUrl,
    lastVerifiedAt: row.lastVerifiedAt,
    verified: row.verified,
  }));

  const kinds = new Set(evidence.map((row) => row.evidenceKind));
  const verifiedKinds = new Set(evidence.filter((row) => row.verified).map((row) => row.evidenceKind));
  const onlyRosterCount =
    evidence.length > 0 &&
    evidence.every(
      (row) => row.evidenceKind === "roster_count" || row.evidenceKind === "official_current_roster",
    );

  if (evidence.length === 0 || onlyRosterCount) {
    return {
      status: "unknown",
      explanation:
        "Roster count or an official roster URL alone is not evidence that this school needs the position.",
      evidenceUsed,
      missingInformation: [
        "Verified graduating or transfer departures",
        "Official recruiting statement or questionnaire",
        "Verified coach request for film or information",
      ],
      sourceLinks,
    };
  }

  if (DIRECT_SIGNAL_KINDS.some((kind) => verifiedKinds.has(kind))) {
    return {
      status: "direct_recruiting_signal",
      explanation:
        "A verified staff request or official questionnaire is stored. That is a recruiting signal, not a claim that the school needs this athlete.",
      evidenceUsed,
      missingInformation: [],
      sourceLinks,
    };
  }

  if (STRONG_KINDS.some((kind) => verifiedKinds.has(kind)) && CONTEXT_KINDS.some((kind) => kinds.has(kind))) {
    return {
      status: "strong_evidence",
      explanation:
        "Verified departure or recruiting-statement evidence is stored alongside roster context. This remains opportunity context, not a need claim.",
      evidenceUsed,
      missingInformation: ["Verified coach interaction if one occurs"],
      sourceLinks,
    };
  }

  if (STRONG_KINDS.some((kind) => verifiedKinds.has(kind)) || CONTEXT_KINDS.some((kind) => verifiedKinds.has(kind))) {
    return {
      status: "evidence_present",
      explanation:
        "Some verified roster or recruiting-context evidence is stored. It does not mean the school needs this position.",
      evidenceUsed,
      missingInformation: ["Additional verified departure or recruiting-statement evidence"],
      sourceLinks,
    };
  }

  return {
    status: "possible",
    explanation:
      "Unverified or incomplete opportunity notes are stored. They stay possible until verified.",
    evidenceUsed,
    missingInformation: ["Verification of the stored opportunity notes"],
    sourceLinks,
  };
}
