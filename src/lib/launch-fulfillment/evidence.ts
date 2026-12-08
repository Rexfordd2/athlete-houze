import { scanTextForBannedClaims } from "@/lib/athlete-houze/safety";
import type { DeliverableKey } from "./lifecycle";

/**
 * Approved fallback when Vanta, GameSpeed, and NIL Roster are not part of
 * fulfillment. The operator records where the evidence was seen. This is not
 * a file upload and it does not contact a coach.
 */
export const EVIDENCE_SOURCES = [
  "Saved Athlete Graph",
  "Saved Recruiting FitMap",
  "Saved 14-day plan",
  "Saved proof checklist",
  "Saved parent summary",
  "Scheduled 20-minute review",
  "Completed 20-minute review",
  "Family-supplied document",
  "Manual evidence note",
] as const;

export type EvidenceSource = (typeof EVIDENCE_SOURCES)[number];

export type EvidenceKind = "saved_record" | "manual_note";

const SOURCE_KIND: Record<EvidenceSource, EvidenceKind> = {
  "Saved Athlete Graph": "saved_record",
  "Saved Recruiting FitMap": "saved_record",
  "Saved 14-day plan": "saved_record",
  "Saved proof checklist": "saved_record",
  "Saved parent summary": "saved_record",
  "Scheduled 20-minute review": "saved_record",
  "Completed 20-minute review": "saved_record",
  "Family-supplied document": "manual_note",
  "Manual evidence note": "manual_note",
};

const SOURCES_FOR_DELIVERABLE: Record<DeliverableKey, readonly EvidenceSource[]> = {
  athleteGraph: ["Saved Athlete Graph", "Manual evidence note"],
  fitmap: ["Saved Recruiting FitMap", "Family-supplied document", "Manual evidence note"],
  plan: ["Saved 14-day plan", "Manual evidence note"],
  checklist: ["Saved proof checklist", "Family-supplied document", "Manual evidence note"],
  parentSummary: ["Saved parent summary", "Manual evidence note"],
  review: ["Completed 20-minute review", "Manual evidence note"],
};

const OUTCOME_CLAIM = [
  /\bscholarship offer\b/i,
  /\broster spot\b/i,
  /\bnil income\b/i,
  /\bnil deal\b/i,
  /\bcoach(?:es)? will (?:contact|reply|email|call|text)\b/i,
  /\b(?:emailed|texted|messaged) (?:the )?coaches?\b/i,
  /\boutreach (?:was|has been) sent\b/i,
  /\bwill (?:get|receive) (?:a |an )?(?:scholarship|offer|roster)\b/i,
];

const CARD_NUMBER = /\b(?:\d[ -]*?){13,19}\b/;

/**
 * A school shown to a family as verified must rest on a fresh official-source
 * check, matching the contact policy's 30-day `verified_current` window. The
 * saved catalog's own dates do not count; the operator's dated check does.
 */
export const FITMAP_SOURCE_FRESHNESS_DAYS = 30;
const OFFICIAL_SOURCE_URL = /\bhttps:\/\/[^\s/]+\.[^\s]+/i;

function claimsSourceVerification(statement: string): boolean {
  const withoutNegatives = statement.replace(/\bunverified\b/gi, "").replace(/\bnot verified\b/gi, "");
  return /\b(verified|source checked)\b/i.test(withoutNegatives);
}

export interface DeliverableEvidence {
  sourceLabel: EvidenceSource;
  observedAt: string;
  statement: string;
  kind: EvidenceKind;
  boundariesAcknowledged: true;
  recordedBy: string;
  recordedAt: string;
}

export interface EvidenceDraft {
  sourceLabel: string;
  observedAt: string;
  statement: string;
  boundariesAcknowledged: boolean;
  recordedBy: string;
  recordedAt?: string;
}

export function sourcesForDeliverable(key: DeliverableKey): readonly EvidenceSource[] {
  return SOURCES_FOR_DELIVERABLE[key];
}

export function evidenceRefusal(
  key: DeliverableKey,
  draft: EvidenceDraft,
  now = new Date(),
): string | null {
  if (!draft.boundariesAcknowledged) {
    return "Confirm that this note promises no scholarship, roster, NIL income, or coach contact.";
  }
  if (!SOURCES_FOR_DELIVERABLE[key].includes(draft.sourceLabel as EvidenceSource)) {
    return "Choose an approved evidence source for this deliverable.";
  }
  const statement = draft.statement.trim().replace(/\s+/g, " ");
  if (statement.length < 20 || statement.length > 600) {
    return "Describe the evidence in 20 to 600 characters.";
  }
  if (CARD_NUMBER.test(statement) || CARD_NUMBER.test(draft.sourceLabel)) {
    return "Remove payment card numbers. Record only a receipt reference elsewhere.";
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.observedAt)) {
    return "Enter the date the evidence was observed.";
  }
  const observed = new Date(`${draft.observedAt}T00:00:00.000Z`);
  if (!Number.isFinite(observed.getTime())) {
    return "Enter the date the evidence was observed.";
  }
  const latest = new Date(now);
  latest.setUTCDate(latest.getUTCDate() + 1);
  if (observed.getTime() > latest.getTime()) {
    return "The observation date cannot be in the future.";
  }
  const banned = scanTextForBannedClaims(statement);
  if (banned.length > 0 || OUTCOME_CLAIM.some((pattern) => pattern.test(statement))) {
    return "Remove unsupported recruiting claims before approving this deliverable.";
  }
  if (key === "fitmap" && !/\b(verified|unverified|source checked)\b/i.test(statement)) {
    return "Say whether each FitMap source was verified or left unverified.";
  }
  if (key === "fitmap" && claimsSourceVerification(statement)) {
    if (!OFFICIAL_SOURCE_URL.test(statement)) {
      return "A verified school needs the official https source you checked. Otherwise label it unverified.";
    }
    const oldest = new Date(now);
    oldest.setUTCDate(oldest.getUTCDate() - FITMAP_SOURCE_FRESHNESS_DAYS);
    if (observed.getTime() < Date.UTC(oldest.getUTCFullYear(), oldest.getUTCMonth(), oldest.getUTCDate())) {
      return `A verified school needs an official-source check from the last ${FITMAP_SOURCE_FRESHNESS_DAYS} days. Recheck it, or label it unverified.`;
    }
  }
  if (!draft.recordedBy.trim()) {
    return "An operator identity is required on the evidence note.";
  }
  return null;
}

export interface SavedRecordFacts {
  sessionId: string | null;
  targetCount: number;
  graphObservationCount: number;
  unavailable: boolean;
}

/**
 * A "Saved ..." source must point at a record that exists. When it does not,
 * the operator uses a manual evidence note and says what was checked.
 */
export function savedRecordRefusal(
  sourceLabel: string,
  facts: SavedRecordFacts,
): string | null {
  if (SOURCE_KIND[sourceLabel as EvidenceSource] !== "saved_record") return null;
  if (facts.unavailable) {
    return "Saved records could not be read. Retry before approving from a saved record.";
  }
  switch (sourceLabel as EvidenceSource) {
    case "Saved Athlete Graph":
      return facts.graphObservationCount > 0
        ? null
        : "This athlete has no saved Athlete Graph measurements. Record one, or use a manual evidence note.";
    case "Saved Recruiting FitMap":
      return facts.targetCount > 0
        ? null
        : "This athlete's saved board has no FitMap targets yet.";
    case "Saved 14-day plan":
    case "Saved proof checklist":
      return facts.sessionId
        ? null
        : "There is no saved Recruiting Board, so the plan and checklist have no proof gaps to come from.";
    default:
      return null;
  }
}

export function buildDeliverableEvidence(
  key: DeliverableKey,
  draft: EvidenceDraft,
  now = new Date(),
): DeliverableEvidence | null {
  if (evidenceRefusal(key, draft, now)) return null;
  const sourceLabel = draft.sourceLabel as EvidenceSource;
  return {
    sourceLabel,
    observedAt: draft.observedAt,
    statement: draft.statement.trim().replace(/\s+/g, " "),
    kind: SOURCE_KIND[sourceLabel],
    boundariesAcknowledged: true,
    recordedBy: draft.recordedBy.trim(),
    recordedAt: draft.recordedAt ?? now.toISOString(),
  };
}
