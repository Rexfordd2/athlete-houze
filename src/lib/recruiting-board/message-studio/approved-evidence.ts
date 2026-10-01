import "server-only";

import { and, desc, eq, isNull } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { athletes } from "@/db/schema";
import {
  athleteGraphAttributeDefinitions,
  athleteObservations,
} from "@/db/schema/athlete-graph";
import { athletePassports, passportShareLinks } from "@/db/schema/passport";
import { isOwnedAthleteUuid } from "@/lib/auth/owned-athlete-id";
import { GRAPH_ORDINAL_LABELS } from "@/lib/athlete-graph/self-reported-fields";
import { isApprovedAthleteHouzeOrigin } from "@/lib/http/approved-origins";
import {
  isPassportShareUsable,
} from "@/lib/passport/approved-share-scope";
import { isSafeHttpUrl } from "@/lib/recruiting-board/safety-gates";
import type { ApprovedAthleteEvidence, ApprovedEvidenceItem } from "./types";

const PRIVATE_ATTRIBUTE_KEYS = new Set([
  "home_address",
  "exact_address",
  "parent_phone",
  "parent_email",
  "medical_note",
  "financial_record",
  "deal_amount",
  "deal_value",
  "nil_contract",
  "business_contact",
  "nil_compensation",
  "contract_value",
]);

function verificationFromSource(
  source: string,
): ApprovedEvidenceItem["verificationStatus"] {
  if (source === "imported") return "imported";
  if (source === "operator" || source === "trainer" || source === "coach") {
    return "source_attested";
  }
  return "athlete_reported";
}

function formatObservationValue(row: {
  valueNumber: number | null;
  valueText: string | null;
  valueOrdinal: number | null;
  ordinalLabels: string[] | null;
}): string | null {
  if (row.valueNumber != null) return String(row.valueNumber);
  if (row.valueText?.trim()) return row.valueText.trim();
  if (row.valueOrdinal != null) {
    const label = row.ordinalLabels?.[row.valueOrdinal];
    return GRAPH_ORDINAL_LABELS[label ?? ""] ?? label ?? `Level ${row.valueOrdinal}`;
  }
  return null;
}

function publicSiteOrigin(): string {
  const site = process.env.SITE_URL?.trim() || process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (site) {
    try {
      return new URL(site).origin;
    } catch {
      /* fall through */
    }
  }
  return "https://athletehouze.com";
}

/**
 * Server-only approved facts for drafts, Intelligence, and Passport.
 * Never returns the private Graph payload. Unknown stays unknown.
 */
export async function loadApprovedAthleteEvidence(
  db: DbClient,
  athleteId: string | null | undefined,
): Promise<ApprovedAthleteEvidence> {
  const empty: ApprovedAthleteEvidence = {
    items: [],
    identity: {
      displayName: null,
      sport: null,
      primaryPosition: null,
      graduationYear: null,
      actualLocation: null,
    },
    approvedPassportShareUrl: null,
    approvedPassportSharePath: null,
    passportShareReviewRequired: false,
  };

  if (!isOwnedAthleteUuid(athleteId)) return empty;

  const [athlete] = await db
    .select({
      displayName: athletes.displayName,
      primarySport: athletes.primarySport,
      positionCode: athletes.positionCode,
      gradYear: athletes.gradYear,
      homeState: athletes.homeState,
    })
    .from(athletes)
    .where(eq(athletes.id, athleteId))
    .limit(1);

  const rows = await db
    .select({
      id: athleteObservations.id,
      attributeKey: athleteGraphAttributeDefinitions.attributeKey,
      label: athleteGraphAttributeDefinitions.label,
      valueNumber: athleteObservations.valueNumber,
      valueText: athleteObservations.valueText,
      valueOrdinal: athleteObservations.valueOrdinal,
      ordinalLabels: athleteGraphAttributeDefinitions.ordinalLabels,
      unit: athleteObservations.unit,
      observedAt: athleteObservations.observedAt,
      source: athleteObservations.source,
      notes: athleteObservations.notes,
      visibility: athleteObservations.visibility,
      archivedAt: athleteObservations.archivedAt,
    })
    .from(athleteObservations)
    .innerJoin(
      athleteGraphAttributeDefinitions,
      eq(
        athleteObservations.attributeDefinitionId,
        athleteGraphAttributeDefinitions.id,
      ),
    )
    .where(
      and(
        eq(athleteObservations.athleteId, athleteId),
        isNull(athleteObservations.archivedAt),
      ),
    )
    .orderBy(desc(athleteObservations.observedAt));

  const latestByKey = new Map<string, (typeof rows)[number]>();
  const items: ApprovedEvidenceItem[] = [];
  for (const row of rows) {
    if (PRIVATE_ATTRIBUTE_KEYS.has(row.attributeKey)) continue;
    if (
      row.attributeKey.startsWith("nil_") &&
      row.attributeKey !== "nil_readiness_status"
    ) {
      continue;
    }
    if (row.visibility === "athlete_private" || row.visibility === "operator_only") {
      continue;
    }
    if (!latestByKey.has(row.attributeKey)) latestByKey.set(row.attributeKey, row);
    const value = formatObservationValue(row);
    if (!value) continue;
    items.push({
      id: row.id,
      attributeKey: row.attributeKey,
      label: row.label,
      value,
      unit: row.unit,
      observedAt: row.observedAt.toISOString(),
      provenance: row.source,
      verificationStatus: verificationFromSource(row.source),
      mayShareWithCoach:
        row.visibility === "share_safe_passport" ||
        row.visibility === "coach_relevant",
      notes: row.notes,
    });
  }

  const [share] = await db
    .select({
      shareToken: passportShareLinks.shareToken,
      audience: passportShareLinks.audience,
      status: passportShareLinks.status,
      expiresAt: passportShareLinks.expiresAt,
    })
    .from(passportShareLinks)
    .where(
      and(
        eq(passportShareLinks.athleteId, athleteId),
        eq(passportShareLinks.status, "active"),
      ),
    )
    .orderBy(desc(passportShareLinks.createdAt));

  const [passport] = await db
    .select({
      status: athletePassports.status,
      visibility: athletePassports.visibility,
      approvalStatus: athletePassports.approvalStatus,
      metadata: athletePassports.metadata,
    })
    .from(athletePassports)
    .where(eq(athletePassports.athleteId, athleteId))
    .limit(1);

  const shareGate = passport
    ? isPassportShareUsable(passport)
    : { usable: false, reason: "not_published" as const };
  const reviewRequired = shareGate.reason === "review_required";

  const shareUsable =
    Boolean(share) &&
    shareGate.usable &&
    (share!.audience === "coach" || share!.audience === "recruiter") &&
    (!share!.expiresAt || share!.expiresAt > new Date());

  const sharePath = shareUsable
    ? `/passport/share/${share.shareToken}`
    : null;
  const origin = publicSiteOrigin();
  const shareUrl =
    sharePath && isApprovedAthleteHouzeOrigin(origin)
      ? `${origin}${sharePath}`
      : sharePath && isSafeHttpUrl(`${origin}${sharePath}`)
        ? `${origin}${sharePath}`
        : null;

  return {
    items,
    identity: {
      displayName: athlete?.displayName?.trim() || null,
      sport: athlete?.primarySport?.trim() || null,
      primaryPosition: athlete?.positionCode?.trim() || null,
      graduationYear:
        typeof athlete?.gradYear === "number" ? String(athlete.gradYear) : null,
      actualLocation: athlete?.homeState?.trim() || null,
    },
    approvedPassportShareUrl: shareUrl,
    approvedPassportSharePath: sharePath,
    passportShareReviewRequired: reviewRequired,
    latestByKey: Object.fromEntries(
      [...latestByKey.entries()].map(([key, row]) => [
        key,
        formatObservationValue(row),
      ]),
    ),
  };
}

export function latestEvidenceValue(
  evidence: ApprovedAthleteEvidence,
  attributeKey: string,
): string | null {
  const fromMap = evidence.latestByKey?.[attributeKey]?.trim();
  if (fromMap) return fromMap;
  const item = evidence.items.find((row) => row.attributeKey === attributeKey);
  return item?.value?.trim() || null;
}
