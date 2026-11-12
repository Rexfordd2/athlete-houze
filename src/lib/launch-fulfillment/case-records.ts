import "server-only";

import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  athleteObservations,
  athletes,
  athleteUserRelationships,
  consentRecords,
  recruitingBoardSessions,
  users,
} from "@/db/schema";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import type { PilotAgeBand } from "@/lib/founding-athlete/age-band";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import { readLegalDocumentsStatus } from "@/lib/privacy/legal-documents";
import { buildProofChecklist, type ProofChecklistItem } from "@/lib/recruiting-board/proof-checklist";
import { getRecruitingSessionStore } from "@/lib/recruiting-board/session-store";
import {
  evaluateEligibility,
  type EligibilityFacts,
  type EligibilityResult,
} from "./eligibility";

export async function loadEligibilityFacts(athleteId: string): Promise<EligibilityFacts> {
  return withSchemaReadiness(async () => {
    const db = getDb();
    const [athlete] = await db
      .select({
        id: athletes.id,
        displayName: athletes.displayName,
        classification: athletes.classification,
        gradYear: athletes.gradYear,
        primarySport: athletes.primarySport,
        positionCode: athletes.positionCode,
      })
      .from(athletes)
      .where(eq(athletes.id, athleteId))
      .limit(1);
    if (!athlete) {
      return { athlete: null, isDemoAthlete: false, holders: [], consents: [], firstSession: null };
    }

    const relationships = await db
      .select({
        userId: athleteUserRelationships.userId,
        relationshipType: athleteUserRelationships.relationshipType,
        accountStatus: users.accountStatus,
      })
      .from(athleteUserRelationships)
      .innerJoin(users, eq(users.id, athleteUserRelationships.userId))
      .where(
        and(
          eq(athleteUserRelationships.athleteId, athleteId),
          eq(athleteUserRelationships.status, "active"),
          isNull(athleteUserRelationships.revokedAt),
          inArray(athleteUserRelationships.relationshipType, ["athlete_self", "guardian"]),
        ),
      );
    const holders = relationships.map((row) => ({
      userId: row.userId,
      relationshipType: row.relationshipType as "athlete_self" | "guardian",
      accountActive: row.accountStatus === "active",
    }));

    const holderIds = holders.map((holder) => holder.userId);
    const consentRows = holderIds.length
      ? await db
          .select({
            userId: consentRecords.userId,
            documentType: consentRecords.documentType,
            policyVersion: consentRecords.policyVersion,
            termsVersion: consentRecords.termsVersion,
            youthPath: consentRecords.youthPath,
            guardianAcknowledged: consentRecords.guardianAcknowledged,
            ageGate: consentRecords.ageGate,
            athleteId: consentRecords.athleteId,
            createdAt: consentRecords.createdAt,
          })
          .from(consentRecords)
          .where(inArray(consentRecords.userId, holderIds))
      : [];
    const athleteConsentRows = await db
      .select({
        userId: consentRecords.userId,
        documentType: consentRecords.documentType,
        policyVersion: consentRecords.policyVersion,
        termsVersion: consentRecords.termsVersion,
        youthPath: consentRecords.youthPath,
        guardianAcknowledged: consentRecords.guardianAcknowledged,
        ageGate: consentRecords.ageGate,
        athleteId: consentRecords.athleteId,
        createdAt: consentRecords.createdAt,
      })
      .from(consentRecords)
      .where(eq(consentRecords.athleteId, athleteId));

    const seen = new Set<string>();
    const consents = [...consentRows, ...athleteConsentRows]
      .filter((row) => {
        const key = `${row.userId}|${row.documentType}|${row.policyVersion}|${row.createdAt.toISOString()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((row) => ({
        userId: row.userId ?? "",
        documentType: row.documentType ?? null,
        policyVersion: row.policyVersion,
        termsVersion: row.termsVersion,
        youthPath: row.youthPath,
        guardianAcknowledged: row.guardianAcknowledged,
        ageGate: row.ageGate,
        athleteId: row.athleteId,
        createdAt: row.createdAt.toISOString(),
      }));

    const [session] = await db
      .select({ id: recruitingBoardSessions.id, createdAt: recruitingBoardSessions.createdAt })
      .from(recruitingBoardSessions)
      .where(eq(recruitingBoardSessions.athleteId, athleteId))
      .orderBy(asc(recruitingBoardSessions.createdAt))
      .limit(1);

    return {
      athlete,
      isDemoAthlete: athlete.id === DEMO_ATHLETE_ID,
      holders,
      consents,
      firstSession: session ? { id: session.id, createdAt: session.createdAt.toISOString() } : null,
    };
  }, "proofSprintCase.eligibilityFacts");
}

export async function checkProofSprintEligibility(
  athleteId: string,
  now = new Date(),
  ageBand?: PilotAgeBand,
): Promise<EligibilityResult> {
  const [facts, legal] = await Promise.all([
    loadEligibilityFacts(athleteId),
    Promise.resolve(readLegalDocumentsStatus()),
  ]);
  return evaluateEligibility(
    facts,
    { ready: legal.ready, privacyVersion: legal.privacyVersion, termsVersion: legal.termsVersion },
    now,
    ageBand,
  );
}

export interface CaseEvidenceSnapshot {
  sessionId: string | null;
  sessionStatus: string | null;
  proofGaps: ProofChecklistItem[];
  targetCount: number;
  verifiedTargetCount: number;
  graphObservationCount: number;
  /** A read failed. The snapshot is incomplete, not empty. */
  unavailable: boolean;
}

/**
 * The saved records behind a case, from the athlete's most recent board.
 * Read by the operator queue and the family pages so the 14-day plan and
 * checklist come from this athlete's own proof gaps. Never throws: a failed
 * read is reported, not hidden.
 */
export async function loadCaseEvidence(input: {
  athleteId: string;
  recruitingSessionId: string | null;
}): Promise<CaseEvidenceSnapshot> {
  const snapshot: CaseEvidenceSnapshot = {
    sessionId: null,
    sessionStatus: null,
    proofGaps: [],
    targetCount: 0,
    verifiedTargetCount: 0,
    graphObservationCount: 0,
    unavailable: false,
  };

  try {
    const db = getDb();
    const [graph] = await db
      .select({ value: count() })
      .from(athleteObservations)
      .where(
        and(
          eq(athleteObservations.athleteId, input.athleteId),
          isNull(athleteObservations.archivedAt),
        ),
      );
    snapshot.graphObservationCount = Number(graph?.value ?? 0);

    const [latest] = await db
      .select({ id: recruitingBoardSessions.id })
      .from(recruitingBoardSessions)
      .where(eq(recruitingBoardSessions.athleteId, input.athleteId))
      .orderBy(desc(recruitingBoardSessions.updatedAt))
      .limit(1);
    const sessionId = latest?.id ?? input.recruitingSessionId;
    if (sessionId) {
      const session = await getRecruitingSessionStore().loadSession(sessionId);
      if (session) {
        snapshot.sessionId = session.id;
        snapshot.sessionStatus = session.status;
        const pkg = session.package;
        if (pkg) {
          snapshot.proofGaps = buildProofChecklist(pkg.missingProof);
          const targetIds = new Set(pkg.best25Targets.map((target) => target.id));
          snapshot.targetCount = targetIds.size;
          snapshot.verifiedTargetCount = new Set(
            (session.verifications ?? [])
              .map((verification) => verification.targetId)
              .filter((id) => targetIds.has(id)),
          ).size;
        }
      }
    }
  } catch {
    snapshot.unavailable = true;
  }
  return snapshot;
}
