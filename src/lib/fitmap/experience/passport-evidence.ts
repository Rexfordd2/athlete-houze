import { sanitizePassportLanguage } from "@/lib/passport/sanitize-passport-language";
import type { FitMapDecisionRecord } from "../decisions";
import type { FitMapEvaluationSnapshot } from "../engine/types";

export interface ApprovedFitMapFactInput {
  reviewStatus: string;
  factKind: string;
  organizationName?: string | null;
  organizationId?: string | null;
  sourceUrl?: string | null;
}

export interface ApprovedFitMapPassportEvidence {
  proofKey: string;
  proofType: "recruiting";
  sourceType: "fitmap_evidence";
  sourceId: null;
  title: string;
  summary: string;
  metricLabel: string;
  metricValue: string;
  organizationName: string;
  sourceUrl: string | null;
}

const PRIVATE_DATA_PATTERN =
  /@|phone|ssn|session[_-]?id|clerk|guardianPrivate|athletePrivate|password/i;

function publicSafeText(value: string): string {
  return sanitizePassportLanguage(value).text.replace(/\s+/g, " ").trim();
}

function isShareSafe(value: string): boolean {
  return Boolean(value) && !PRIVATE_DATA_PATTERN.test(value);
}

function schoolProofKey(prefix: string, organizationId: string | null | undefined, fallback: string): string {
  return `${prefix}-${organizationId || fallback}`
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .slice(0, 80);
}

/**
 * Share-safe Passport cards from operator-approved Recruiting FitMap evidence only.
 * Private notes, emails, session ids, and internal actor ids stay out.
 */
export function buildApprovedFitMapPassportEvidence(input: {
  facts?: ApprovedFitMapFactInput[] | null;
  snapshots?: FitMapEvaluationSnapshot[] | null;
  decisions?: FitMapDecisionRecord[] | null;
}): ApprovedFitMapPassportEvidence[] {
  const cards: ApprovedFitMapPassportEvidence[] = [];
  const seen = new Set<string>();

  for (const fact of input.facts ?? []) {
    if (fact.reviewStatus !== "approved") continue;
    const organizationName = publicSafeText(fact.organizationName ?? "A program");
    if (!isShareSafe(organizationName)) continue;
    const sourceUrl =
      typeof fact.sourceUrl === "string" && /^https?:\/\//i.test(fact.sourceUrl)
        ? fact.sourceUrl
        : null;
    const title = publicSafeText(`Recruiting FitMap — ${organizationName}`);
    const summary = publicSafeText(
      `Approved program evidence is on file for ${organizationName}. ${fact.factKind.replaceAll("_", " ")} was reviewed from an official source. Planning aid only — not an offer or admission prediction.`,
    );
    const proofKey = schoolProofKey(
      `fitmap-approved-${fact.factKind}`,
      fact.organizationId,
      organizationName,
    );
    if (seen.has(proofKey) || !isShareSafe(title) || !isShareSafe(summary)) continue;
    seen.add(proofKey);
    cards.push({
      proofKey,
      proofType: "recruiting",
      sourceType: "fitmap_evidence",
      sourceId: null,
      title,
      summary,
      metricLabel: "Review",
      metricValue: "approved",
      organizationName,
      sourceUrl,
    });
  }

  for (const snapshot of input.snapshots ?? []) {
    const approvedAligned = snapshot.factors.filter(
      (factor) => factor.status === "aligned" && factor.sourceIds.length > 0,
    );
    if (approvedAligned.length === 0) continue;
    const organizationName = publicSafeText(snapshot.organizationName ?? "A program");
    if (!isShareSafe(organizationName)) continue;
    const proofKey = schoolProofKey("fitmap-aligned", snapshot.targetId, organizationName);
    if (seen.has(proofKey)) continue;
    const summary = publicSafeText(
      `${organizationName} has ${approvedAligned.length} aligned Recruiting FitMap factor${approvedAligned.length === 1 ? "" : "s"} with stored sources. This is a planning note, not a prediction.`,
    );
    if (!isShareSafe(summary)) continue;
    seen.add(proofKey);
    cards.push({
      proofKey,
      proofType: "recruiting",
      sourceType: "fitmap_evidence",
      sourceId: null,
      title: publicSafeText(`Recruiting FitMap factors — ${organizationName}`),
      summary,
      metricLabel: "Aligned factors",
      metricValue: String(approvedAligned.length),
      organizationName,
      sourceUrl: null,
    });
  }

  for (const decision of input.decisions ?? []) {
    if (decision.decision !== "keep") continue;
    const organizationName = publicSafeText(decision.organizationName);
    if (!isShareSafe(organizationName)) continue;
    const proofKey = schoolProofKey("fitmap-keep", decision.organizationId, organizationName);
    if (seen.has(proofKey)) continue;
    const summary = publicSafeText(
      `Family labeled ${organizationName} as keep on Recruiting FitMap. Label only — not a commitment or offer.`,
    );
    if (!isShareSafe(summary)) continue;
    seen.add(proofKey);
    cards.push({
      proofKey,
      proofType: "recruiting",
      sourceType: "fitmap_evidence",
      sourceId: null,
      title: publicSafeText(`Shortlist keep — ${organizationName}`),
      summary,
      metricLabel: "Shortlist",
      metricValue: "keep",
      organizationName,
      sourceUrl:
        decision.sourceUrl && /^https?:\/\//i.test(decision.sourceUrl) ? decision.sourceUrl : null,
    });
  }

  return cards;
}

export function passportEvidenceHasPrivateData(evidence: ApprovedFitMapPassportEvidence): boolean {
  const blob = `${evidence.proofKey} ${evidence.title} ${evidence.summary} ${evidence.organizationName} ${evidence.sourceUrl ?? ""}`;
  return PRIVATE_DATA_PATTERN.test(blob);
}
