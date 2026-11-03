/**
 * Signed ingest of a persisted disposable Vanta assessment into the loopback
 * Athlete Houze database that already holds the GameSpeed baseline.
 *
 * Reads the Vanta rows through a second connection. Refuses Neon and any
 * hosted project hostname. Skipped unless VANTA_HOUZE_INGEST_PROOF=loopback.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { and, eq, or } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { __resetDbClientForTests, getDb } from "@/db/client";
import { appReports, athleteExternalIdentities } from "@/db/schema";
import {
  authenticateAppReportRequest,
  signAppReportBody,
} from "@/lib/intelligence-spine/auth";
import { ingestAppReport } from "@/lib/intelligence-spine/ingest";
import {
  disconnectExternalIdentity,
  upsertConsentedIdentity,
} from "@/lib/intelligence-spine/identity";
import { primaryEligibleHandoff } from "./build-handoffs";
import { loadEcosystemHandoffPlan } from "./load-handoffs";
import { selfReportCompletesHouzeWork } from "./types";

const HOUZE_A = "6c717e0f-62fb-4717-81db-8db82ddd6900";
const HOUZE_B = "3912e9f6-bb37-46ac-9c5b-7890f817117e";
const PROOF_FILE =
  process.env.VANTA_MOVEMENT_PROOF_FILE ??
  "/opt/cursor/artifacts/p2-vanta-movement-proof.json";
const NOW = new Date("2026-10-13T18:00:00.000Z");
const BANNED = [
  "puwjpnmlfwaxtrjtxxsj",
  "juyggnkcwfwdbhguzdgn",
  "neon.tech",
  "ep-rough-shadow",
  "ep-spring-base",
];

type ProofFile = {
  athleteA: string;
  athleteB: string;
  coachId: string;
  originalRepId: string;
  retryRepId: string;
  originalAnalysis: { id: string; primaryScore: number | null };
  retryAnalysis: { id: string; primaryScore: number | null };
  pose: { ok: boolean; reason: string; inferenceCallCount: number };
  coachCue: string;
};

type AnalysisRow = {
  id: string;
  rep_capture_id: string;
  athlete_id: string;
  movement_id: string;
  status: string;
  processor: string;
  next_action: string;
  manual_review_required: boolean;
  published_to_athlete: boolean;
  primary_score: number | null;
  score_provenance: string;
  analyzed_at: string;
  failure_reason: string;
  adapter_id: string;
};

type ReviewRow = {
  id: string;
  coach_id: string;
  rep_capture_id: string;
  notes: string;
  review_status: string;
  reviewed_at: string;
};

function assertUuid(value: string, label: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new Error(`${label} is not a uuid`);
  }
}

function assertSafeText(value: string, label: string) {
  const lowered = value.toLowerCase();
  for (const banned of BANNED) {
    if (lowered.includes(banned)) {
      throw new Error(`${label} names a banned target`);
    }
  }
}

function loopbackHouzeEnabled(): boolean {
  if (process.env.VANTA_HOUZE_INGEST_PROOF !== "loopback") return false;
  const raw = process.env.DATABASE_URL ?? "";
  assertSafeText(raw, "DATABASE_URL");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("DATABASE_URL is not a URL");
  }
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    throw new Error("Houze database host is not loopback");
  }
  if (url.pathname !== "/athlete_houze_disposable") {
    throw new Error("Houze database is not the disposable database");
  }
  return true;
}

function psqlJson<T>(databaseUrl: string, sql: string): T {
  assertSafeText(databaseUrl, "database url");
  let raw = "";
  try {
    raw = execFileSync(
      "psql",
      [databaseUrl, "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", sql],
      { encoding: "utf8" },
    ).trim();
  } catch {
    throw new Error("Loopback database query failed");
  }
  return JSON.parse(raw) as T;
}

function vantaDatabaseUrl(): string {
  const file = process.env.VANTA_STATUS_FILE ?? "/tmp/vanta-status.json";
  const raw = readFileSync(file, "utf8");
  assertSafeText(raw, "Vanta status");
  const parsed = JSON.parse(raw) as { API_URL: string; DB_URL: string };
  const api = new URL(parsed.API_URL);
  const db = new URL(parsed.DB_URL);
  if (api.hostname !== "127.0.0.1" && api.hostname !== "localhost") {
    throw new Error("Vanta API host is not loopback");
  }
  if (db.hostname !== "127.0.0.1" && db.hostname !== "localhost") {
    throw new Error("Vanta database host is not loopback");
  }
  if (api.protocol !== "http:") throw new Error("Vanta API is not local http");
  return parsed.DB_URL;
}

function signedBody(body: unknown, secret: string, timestampSeconds = Math.floor(Date.now() / 1000)) {
  const rawBody = JSON.stringify(body);
  const signature = `sha256=${signAppReportBody(rawBody, timestampSeconds, secret)}`;
  return { rawBody, timestamp: String(timestampSeconds), signature };
}

function authenticate(rawBody: string, timestamp: string, signature: string) {
  return authenticateAppReportRequest({
    authorizationHeader: null,
    signatureHeader: signature,
    timestampHeader: timestamp,
    rawBody,
    sourceHeader: "vanta",
  });
}

describe.skipIf(!loopbackHouzeEnabled())(
  "signed Vanta ingest on the disposable Houze database",
  () => {
    it(
      "maps consent, accepts the persisted assessment, and changes the next action",
      async () => {
        const secret = process.env.APP_REPORT_HMAC_SECRET?.trim() ?? "";
        if (secret.length < 16) {
          throw new Error("Loopback HMAC secret is not configured");
        }
        assertSafeText(secret, "HMAC secret");
        __resetDbClientForTests();
        const db = getDb();
        const proof = JSON.parse(readFileSync(PROOF_FILE, "utf8")) as ProofFile;
        for (const [label, value] of [
          ["athleteA", proof.athleteA],
          ["athleteB", proof.athleteB],
          ["originalRep", proof.originalRepId],
          ["retryRep", proof.retryRepId],
          ["originalAnalysis", proof.originalAnalysis.id],
          ["retryAnalysis", proof.retryAnalysis.id],
        ] as const) {
          assertUuid(value, label);
        }
        expect(proof.pose.ok).toBe(false);
        expect(proof.pose.inferenceCallCount).toBeGreaterThan(0);
        expect(proof.pose.reason).toBe("multiple_people");
        expect(proof.originalAnalysis.primaryScore).toBeNull();
        expect(proof.retryAnalysis.primaryScore).toBeNull();

        const vantaDb = vantaDatabaseUrl();
        const analyses = psqlJson<AnalysisRow[]>(
          vantaDb,
          `SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (
             SELECT id::text, rep_capture_id::text, athlete_id::text, movement_id,
                    status, processor, next_action, manual_review_required,
                    published_to_athlete, primary_score, score_provenance,
                    analyzed_at, raw_output->>'failureReason' AS failure_reason,
                    raw_output->>'adapterId' AS adapter_id
             FROM rep_analyses
             WHERE id IN ('${proof.originalAnalysis.id}', '${proof.retryAnalysis.id}')
           ) t`,
        );
        const original = analyses.find((row) => row.id === proof.originalAnalysis.id);
        const retry = analyses.find((row) => row.id === proof.retryAnalysis.id);
        expect(original?.athlete_id).toBe(proof.athleteA);
        expect(retry?.athlete_id).toBe(proof.athleteA);
        expect(original?.movement_id).toBe("first-step-acceleration");
        expect(original?.primary_score).toBeNull();
        expect(retry?.primary_score).toBeNull();
        expect(original?.processor).toBe("vanta-insufficient-data");
        expect(original?.next_action).toBe("review");
        expect(original?.manual_review_required).toBe(true);
        // The coach publish later set this column true. The first report below
        // is the grading result the pipeline stored before that update.
        expect(original?.published_to_athlete).toBe(true);
        expect(retry?.published_to_athlete).toBe(false);

        const review = psqlJson<ReviewRow[]>(
          vantaDb,
          `SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (
             SELECT id::text, coach_id::text, rep_capture_id::text, notes,
                    review_payload->>'status' AS review_status, reviewed_at
             FROM coach_reviews
             WHERE rep_capture_id = '${proof.originalRepId}'
           ) t`,
        )[0];
        expect(review?.notes).toBe(proof.coachCue);
        expect(review?.review_status).toBe("approved");
        expect(review?.coach_id).toBe(proof.coachId);
        expect(Date.parse(review!.reviewed_at)).toBeGreaterThan(
          Date.parse(original!.analyzed_at),
        );
        expect(Date.parse(retry!.analyzed_at)).toBeGreaterThan(
          Date.parse(review!.reviewed_at),
        );

        await db
          .delete(appReports)
          .where(
            and(
              eq(appReports.sourceApp, "vanta"),
              or(
                eq(appReports.externalAthleteId, proof.athleteA),
                eq(appReports.externalAthleteId, proof.athleteB),
                eq(appReports.athleteId, HOUZE_A),
                eq(appReports.athleteId, HOUZE_B),
              ),
            ),
          );

        const before = primaryEligibleHandoff(
          await loadEcosystemHandoffPlan(db, HOUZE_A, {}, {
            viewerRole: "athlete",
            now: NOW,
          }),
        );
        expect(before?.provider).toBe("vanta");
        expect(before?.taskType).toBe("assessment_activity");
        expect(before?.taskLabel).toBe(
          "Film one first-step acceleration assessment",
        );
        expect(before?.connectionStatus).toBe("not_connected");
        expect(selfReportCompletesHouzeWork(before!)).toBe(false);

        const linked = await upsertConsentedIdentity(db, {
          athleteId: HOUZE_A,
          sourceApp: "vanta",
          externalAthleteId: proof.athleteA,
          linkedBy: "consented-connect",
          metadata: { proof: "disposable-vanta-movement", environment: "loopback" },
        });
        expect(linked.ok).toBe(true);

        const baseAttributes = {
          movementId: "first-step-acceleration",
          nextAction: original!.next_action,
          requiresReview: true,
          confidenceBand: "low",
          processor: original!.processor,
          adapterId: original!.adapter_id,
          scoreProvenance: original!.score_provenance,
          poseReason: proof.pose.reason,
          inferenceCallCount: proof.pose.inferenceCallCount,
          usablePoseFramesReturned: 0,
        };

        function vantaReport(input: {
          eventId: string;
          eventType:
            | "performance.assessment.completed"
            | "performance.form_flagged";
          idempotencyKey: string;
          occurredAt: string;
          publishedToAthlete: boolean;
          analysisId: string;
          repId: string;
          summary: string;
          extra?: Record<string, unknown>;
        }) {
          return {
            schemaVersion: "1.0.0" as const,
            eventId: input.eventId,
            eventType: input.eventType,
            sourceApp: "vanta" as const,
            sourceEnvironment: "local" as const,
            externalAthleteId: proof.athleteA,
            athleteId: HOUZE_A,
            occurredAt: new Date(input.occurredAt).toISOString(),
            reportedAt: new Date(input.occurredAt).toISOString(),
            idempotencyKey: input.idempotencyKey,
            payload: {
              title: "First-step acceleration",
              summary: input.summary,
              attributes: {
                ...baseAttributes,
                publishedToAthlete: input.publishedToAthlete,
                analysisId: input.analysisId,
                repCaptureId: input.repId,
                ...(input.extra ?? {}),
              },
            },
            provenance: {
              sourceReferences: [
                { type: "rep_analysis", id: input.analysisId },
                { type: "rep_capture", id: input.repId },
              ],
              sourceRecordId: input.analysisId,
              deviceOrSystem: "vanta-disposable-loopback",
              collectedBy: "persisted-rep-analysis",
            },
            confidence: {
              dataQuality: "low" as const,
              notes: original!.failure_reason,
              sampleSize: proof.pose.inferenceCallCount,
            },
            consent: {
              athleteConsent: true,
              sharingScope: "internal" as const,
            },
          };
        }

        async function accept(body: unknown) {
          const signed = signedBody(body, secret);
          const auth = authenticate(signed.rawBody, signed.timestamp, signed.signature);
          expect(auth.ok).toBe(true);
          if (!auth.ok) return null;
          expect(auth.mode).toBe("hmac");
          return ingestAppReport(db, { rawBody: signed.rawBody, parsedJson: body });
        }

        const insufficient = vantaReport({
          eventId: `vanta-evt-assess-${proof.originalAnalysis.id}`,
          eventType: "performance.assessment.completed",
          idempotencyKey: `vanta:assess:${proof.originalAnalysis.id}`,
          occurredAt: original!.analyzed_at,
          publishedToAthlete: false,
          analysisId: original!.id,
          repId: original!.rep_capture_id,
          summary: original!.failure_reason,
        });
        const acceptedInsufficient = await accept(insufficient);
        expect(acceptedInsufficient?.status).toBe("accepted");
        if (!acceptedInsufficient || acceptedInsufficient.status === "rejected") return;
        expect(acceptedInsufficient.athleteId).toBe(HOUZE_A);
        expect(acceptedInsufficient.identityStatus).toBe("linked");

        const afterInsufficient = primaryEligibleHandoff(
          await loadEcosystemHandoffPlan(db, HOUZE_A, {}, {
            viewerRole: "athlete",
            now: NOW,
          }),
        );
        expect(afterInsufficient?.taskLabel).toBe(
          "Recapture one first-step acceleration assessment",
        );
        expect(afterInsufficient?.taskType).toBe("recapture_review");
        expect(afterInsufficient?.reason).toMatch(/no score is invented/i);
        expect(afterInsufficient?.evidence?.sourceLabel).toBe("Vanta");
        expect(afterInsufficient?.evidence?.uncertainty).toMatch(/not a usable proof/i);
        expect(afterInsufficient?.evidence?.actor).toMatch(/athlete/);
        expect(afterInsufficient?.completionDefinition.length).toBeGreaterThan(20);
        expect(selfReportCompletesHouzeWork(afterInsufficient!)).toBe(false);
        expect(
          Math.abs(
            Date.parse(afterInsufficient!.evidence!.observedAt!) -
              Date.parse(original!.analyzed_at),
          ),
        ).toBeLessThan(1000);

        const reviewed = vantaReport({
          eventId: `vanta-evt-review-${review!.id}`,
          eventType: "performance.form_flagged",
          idempotencyKey: `vanta:coach:${review!.id}`,
          occurredAt: review!.reviewed_at,
          publishedToAthlete: true,
          analysisId: original!.id,
          repId: original!.rep_capture_id,
          summary: review!.notes,
          extra: {
            coachReviewId: review!.id,
            coachId: review!.coach_id,
            reviewStatus: review!.review_status,
            coachingCue: review!.notes,
          },
        });
        const acceptedReview = await accept(reviewed);
        expect(acceptedReview?.status).toBe("accepted");

        const afterReview = primaryEligibleHandoff(
          await loadEcosystemHandoffPlan(db, HOUZE_A, {}, {
            viewerRole: "athlete",
            now: NOW,
          }),
        );
        expect(afterReview?.taskLabel).toBe(
          "Retry one first-step acceleration attempt",
        );
        expect(afterReview?.taskType).toBe("correction_retry");
        expect(afterReview?.reason).toMatch(/needs a correction/i);
        expect(afterReview?.evidence?.sourceLabel).toBe("Vanta");
        expect(afterReview?.evidence?.actor).toMatch(/athlete/);
        expect(afterReview?.completionDefinition).toMatch(/saying you finished does not/i);
        expect(selfReportCompletesHouzeWork(afterReview!)).toBe(false);
        expect(JSON.stringify(afterReview)).not.toMatch(/improv/i);

        const followUp = vantaReport({
          eventId: `vanta-evt-retry-${proof.retryAnalysis.id}`,
          eventType: "performance.assessment.completed",
          idempotencyKey: `vanta:retry:${proof.retryAnalysis.id}`,
          occurredAt: retry!.analyzed_at,
          publishedToAthlete: false,
          analysisId: retry!.id,
          repId: retry!.rep_capture_id,
          summary: retry!.failure_reason,
        });
        const acceptedRetry = await accept(followUp);
        expect(acceptedRetry?.status).toBe("accepted");

        const afterRetry = primaryEligibleHandoff(
          await loadEcosystemHandoffPlan(db, HOUZE_A, {}, {
            viewerRole: "athlete",
            now: NOW,
          }),
        );
        expect(afterRetry?.taskLabel).toBe(
          "Recapture one first-step acceleration assessment",
        );
        expect(afterRetry?.taskType).toBe("recapture_review");
        expect(afterRetry?.reason).toMatch(/no score is invented/i);
        expect(JSON.stringify(afterRetry)).not.toMatch(/improv/i);
        expect(selfReportCompletesHouzeWork(afterRetry!)).toBe(false);
        expect(
          Math.abs(
            Date.parse(afterRetry!.evidence!.observedAt!) -
              Date.parse(retry!.analyzed_at),
          ),
        ).toBeLessThan(1000);

        const replay = await accept(insufficient);
        expect(replay?.status).toBe("duplicated");

        const bad = signedBody(insufficient, secret);
        const rejected = authenticate(
          bad.rawBody,
          bad.timestamp,
          `sha256=${"ab".repeat(32)}`,
        );
        expect(rejected.ok).toBe(false);

        const stale = signedBody(
          { ...followUp, eventId: "vanta-evt-stale-window-probe", idempotencyKey: "vanta:stale:window:probe" },
          secret,
          Math.floor(Date.now() / 1000) - 3600,
        );
        const replayWindow = authenticate(stale.rawBody, stale.timestamp, stale.signature);
        expect(replayWindow.ok).toBe(false);
        if (!replayWindow.ok) expect(replayWindow.errorCode).toBe("AUTH_REPLAY");

        const mismatchBody = {
          ...insufficient,
          eventId: "vanta-evt-mismatch-athlete-b",
          idempotencyKey: "vanta:mismatch:athlete-b",
          athleteId: HOUZE_B,
          occurredAt: new Date(Date.parse(retry!.analyzed_at) + 1000).toISOString(),
          reportedAt: new Date(Date.parse(retry!.analyzed_at) + 1000).toISOString(),
        };
        const mismatch = await accept(mismatchBody);
        expect(mismatch?.status).toBe("conflict");
        if (mismatch && mismatch.status !== "rejected") {
          expect(mismatch.athleteId).toBeNull();
        }

        const revoked = await disconnectExternalIdentity(db, {
          athleteId: HOUZE_A,
          sourceApp: "vanta",
          externalAthleteId: proof.athleteA,
        });
        expect(revoked.length).toBe(1);

        const afterRevokeBody = {
          ...followUp,
          eventId: "vanta-evt-after-revoke",
          idempotencyKey: "vanta:after:revoke:write",
          occurredAt: new Date(Date.parse(retry!.analyzed_at) + 2000).toISOString(),
          reportedAt: new Date(Date.parse(retry!.analyzed_at) + 2000).toISOString(),
        };
        const afterRevoke = await accept(afterRevokeBody);
        expect(afterRevoke?.status).toBe("unresolved");
        if (afterRevoke && afterRevoke.status !== "rejected") {
          expect(afterRevoke.athleteId).toBeNull();
        }

        const planB = await loadEcosystemHandoffPlan(db, HOUZE_B, {}, {
          viewerRole: "athlete",
          now: NOW,
        });
        const serializedB = JSON.stringify(planB);
        expect(serializedB).not.toContain(proof.athleteA);
        expect(serializedB).not.toContain(proof.coachCue);
        expect(serializedB).not.toContain(proof.originalAnalysis.id);
        expect(serializedB).not.toContain(HOUZE_A);
        expect(serializedB).not.toContain("Synthetic Athlete A");
        const bVanta = await db
          .select({ id: appReports.id })
          .from(appReports)
          .where(
            and(eq(appReports.athleteId, HOUZE_B), eq(appReports.sourceApp, "vanta")),
          );
        expect(bVanta).toHaveLength(0);

        const houzeUrl = process.env.DATABASE_URL!;
        const independent = psqlJson<{
          linked: number;
          server: string;
          database: string;
        }>(
          houzeUrl,
          `SELECT json_build_object(
             'linked', (SELECT count(*) FROM app_reports
                        WHERE source_app = 'vanta'
                          AND athlete_id = '${HOUZE_A}'
                          AND processing_status = 'accepted'
                          AND identity_status = 'linked'),
             'server', inet_server_addr()::text,
             'database', current_database()
           )`,
        );
        expect(independent.database).toBe("athlete_houze_disposable");
        expect(independent.server.startsWith("127.0.0.1")).toBe(true);
        expect(Number(independent.linked)).toBe(3);

        const identity = await db
          .select({ status: athleteExternalIdentities.status })
          .from(athleteExternalIdentities)
          .where(
            and(
              eq(athleteExternalIdentities.athleteId, HOUZE_A),
              eq(athleteExternalIdentities.sourceApp, "vanta"),
              eq(athleteExternalIdentities.externalAthleteId, proof.athleteA),
            ),
          );
        expect(identity[0]?.status).toBe("disconnected");

        mkdirSync("/opt/cursor/artifacts", { recursive: true });
        writeFileSync(
          "/opt/cursor/artifacts/p2-vanta-houze-ingest.json",
          JSON.stringify(
            {
              database: "127.0.0.1/athlete_houze_disposable",
              independentRead: independent,
              houzeAthleteA: HOUZE_A,
              houzeAthleteB: HOUZE_B,
              vantaAthleteA: proof.athleteA,
              before: before?.taskLabel,
              afterInsufficient: afterInsufficient?.taskLabel,
              afterCoachReview: afterReview?.taskLabel,
              afterRetry: afterRetry?.taskLabel,
              ingest: {
                insufficient: acceptedInsufficient.status,
                coachReview: acceptedReview?.status,
                retry: acceptedRetry?.status,
                replay: replay?.status,
                mismatch: mismatch?.status,
                afterRevoke: afterRevoke?.status,
              },
              poseReason: proof.pose.reason,
              inferenceCallCount: proof.pose.inferenceCallCount,
              primaryScore: null,
            },
            null,
            2,
          ),
        );
      },
      60_000,
    );
  },
);
