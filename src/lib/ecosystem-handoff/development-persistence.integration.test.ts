/**
 * Non-production persistence for the one development task.
 *
 * Runs only against the loopback database `athlete_houze_next_action`.
 * A Neon host, including any production fingerprint, is refused.
 */
import { createHmac } from "node:crypto";
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { __resetDbClientForTests, getDb } from "@/db/client";
import {
  appReports,
  athleteDomainBarriers,
  athleteExternalIdentities,
  athleteProfiles,
  athletes,
  guardians,
  users,
} from "@/db/schema";
import { authenticateAppReportRequest } from "@/lib/intelligence-spine/auth";
import { gamespeedRoundFixture } from "@/lib/intelligence-spine/fixtures";
import { ingestAppReport } from "@/lib/intelligence-spine/ingest";
import {
  loadEcosystemHandoffPlan,
} from "./load-handoffs";
import { primaryEligibleHandoff } from "./build-handoffs";

const FAMILY_A = {
  userId: "11111111-1111-4111-8111-111111111111",
  athleteId: "22222222-2222-4222-8222-222222222222",
  guardianUserId: "33333333-3333-4333-8333-333333333333",
  displayName: "Synthetic Avery",
  externalId: "gamespeed-synthetic-avery",
};
const FAMILY_B = {
  userId: "44444444-4444-4444-8444-444444444444",
  athleteId: "55555555-5555-4555-8555-555555555555",
  displayName: "Synthetic Blake",
  externalId: "gamespeed-synthetic-blake",
};
const PRIVATE_BARRIER = "PRIVATE GPA dipping do not show";
const PRIVATE_VIDEO = "https://private.example/family-a/raw-video.mp4";
const LOCAL_SECRET = "loopback-only-hmac-secret-32chars";

function loopbackDatabase(): boolean {
  const raw = process.env.DATABASE_URL;
  if (process.env.ONE_NEXT_ACTION_DB !== "loopback" || !raw) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.hostname.includes("neon.tech") || url.pathname.includes("neondb")) {
    throw new Error("Refusing a Neon database for this proof.");
  }
  return (
    (url.hostname === "127.0.0.1" || url.hostname === "localhost") &&
    url.pathname === "/athlete_houze_next_action"
  );
}

async function clearFamilies() {
  const db = getDb();
  const athleteIds = [FAMILY_A.athleteId, FAMILY_B.athleteId];
  const userIds = [FAMILY_A.userId, FAMILY_A.guardianUserId, FAMILY_B.userId];
  for (const externalAthleteId of [FAMILY_A.externalId, FAMILY_B.externalId]) {
    await db
      .delete(appReports)
      .where(eq(appReports.externalAthleteId, externalAthleteId));
  }
  for (const athleteId of athleteIds) {
    await db.delete(appReports).where(eq(appReports.athleteId, athleteId));
    await db
      .delete(athleteExternalIdentities)
      .where(eq(athleteExternalIdentities.athleteId, athleteId));
    await db
      .delete(athleteDomainBarriers)
      .where(eq(athleteDomainBarriers.athleteId, athleteId));
    await db.delete(athleteProfiles).where(eq(athleteProfiles.athleteId, athleteId));
    await db.delete(guardians).where(eq(guardians.athleteId, athleteId));
    await db.delete(athletes).where(eq(athletes.id, athleteId));
  }
  for (const userId of userIds) {
    await db.delete(users).where(eq(users.id, userId));
  }
}

describe.skipIf(!loopbackDatabase())("loopback two-family development task", () => {
  afterAll(async () => {
    await clearFamilies();
  });

  it("persists a signed consented report and isolates the next action", async () => {
    process.env.APP_REPORT_HMAC_SECRET = LOCAL_SECRET;
    process.env.APP_REPORT_TOKEN = "loopback-only-token-32chars-minimum";
    __resetDbClientForTests();
    const db = getDb();
    await clearFamilies();

    await db.insert(users).values([
      {
        id: FAMILY_A.userId,
        email: "avery.synthetic@example.test",
        fullName: FAMILY_A.displayName,
        role: "athlete",
      },
      {
        id: FAMILY_A.guardianUserId,
        email: "avery.guardian@example.test",
        fullName: "Synthetic Avery Guardian",
        role: "guardian",
      },
      {
        id: FAMILY_B.userId,
        email: "blake.synthetic@example.test",
        fullName: FAMILY_B.displayName,
        role: "athlete",
      },
    ]);
    await db.insert(athletes).values([
      {
        id: FAMILY_A.athleteId,
        userId: FAMILY_A.userId,
        gradYear: 2028,
        displayName: FAMILY_A.displayName,
        classification: "high_school",
      },
      {
        id: FAMILY_B.athleteId,
        userId: FAMILY_B.userId,
        gradYear: 2027,
        displayName: FAMILY_B.displayName,
        classification: "high_school",
      },
    ]);
    await db.insert(guardians).values({
      userId: FAMILY_A.guardianUserId,
      athleteId: FAMILY_A.athleteId,
      relationship: "parent",
    });
    await db.insert(athleteProfiles).values({
      athleteId: FAMILY_A.athleteId,
      archetype: "development",
      brandLane: "training",
      goals: ["Sharpen my first step"],
    });
    await db.insert(athleteDomainBarriers).values({
      athleteId: FAMILY_A.athleteId,
      domain: "academic_life_stability",
      visibility: "athlete_and_guardian",
      title: PRIVATE_BARRIER,
      status: "open",
    });
    await db.insert(athleteExternalIdentities).values([
      {
        athleteId: FAMILY_A.athleteId,
        sourceApp: "gamespeed",
        externalAthleteId: FAMILY_A.externalId,
        status: "linked",
        linkedBy: "consented-connect",
        consentedAt: new Date("2026-10-01T00:00:00.000Z"),
      },
      {
        athleteId: FAMILY_B.athleteId,
        sourceApp: "gamespeed",
        externalAthleteId: FAMILY_B.externalId,
        status: "linked",
        linkedBy: "consented-connect",
        consentedAt: new Date("2026-10-01T00:00:00.000Z"),
      },
    ]);

    const report = gamespeedRoundFixture({
      externalAthleteId: FAMILY_A.externalId,
      athleteId: FAMILY_A.athleteId,
      eventId: "gamespeed-evt-avery-0001",
      idempotencyKey: "gamespeed:avery:round:0001",
      occurredAt: "2026-10-10T15:00:00.000Z",
      reportedAt: "2026-10-10T15:00:00.000Z",
      payload: {
        ...gamespeedRoundFixture().payload,
        attributes: {
          client_round_id: "avery-round-0001",
          videoUrl: PRIVATE_VIDEO,
        },
      },
    });
    const rawBody = JSON.stringify(report);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = `sha256=${createHmac("sha256", LOCAL_SECRET)
      .update(`${timestamp}.`)
      .update(rawBody)
      .digest("hex")}`;
    const auth = authenticateAppReportRequest({
      authorizationHeader: null,
      signatureHeader: signature,
      timestampHeader: timestamp,
      rawBody,
    });
    expect(auth.ok).toBe(true);
    if (!auth.ok) return;

    const accepted = await ingestAppReport(db, { rawBody, parsedJson: report });
    expect(accepted.status).toBe("accepted");
    if (accepted.status === "rejected") return;
    expect(accepted.athleteId).toBe(FAMILY_A.athleteId);
    expect(accepted.identityStatus).toBe("linked");

    const duplicated = await ingestAppReport(db, { rawBody, parsedJson: report });
    expect(duplicated.status).toBe("duplicated");

    const wrong = gamespeedRoundFixture({
      externalAthleteId: FAMILY_B.externalId,
      athleteId: FAMILY_A.athleteId,
      eventId: "gamespeed-evt-blake-spoof",
      idempotencyKey: "gamespeed:blake:spoof:0001",
      occurredAt: "2026-10-10T16:00:00.000Z",
      reportedAt: "2026-10-10T16:00:00.000Z",
    });
    const wrongResult = await ingestAppReport(db, {
      rawBody: JSON.stringify(wrong),
      parsedJson: wrong,
    });
    expect(wrongResult.status).toBe("conflict");

    const firstA = await loadEcosystemHandoffPlan(db, FAMILY_A.athleteId, {}, {
      viewerRole: "athlete",
      now: new Date("2026-10-12T12:00:00.000Z"),
    });
    const refreshA = await loadEcosystemHandoffPlan(db, FAMILY_A.athleteId, {}, {
      viewerRole: "athlete",
      now: new Date("2026-10-12T12:00:00.000Z"),
    });
    const planB = await loadEcosystemHandoffPlan(db, FAMILY_B.athleteId, {}, {
      viewerRole: "athlete",
      now: new Date("2026-10-12T12:00:00.000Z"),
    });
    const coachA = await loadEcosystemHandoffPlan(db, FAMILY_A.athleteId, {}, {
      viewerRole: "coach",
      now: new Date("2026-10-12T12:00:00.000Z"),
    });

    const taskA = primaryEligibleHandoff(firstA);
    const taskB = primaryEligibleHandoff(planB);
    expect(taskA!.provider).toBe("vanta");
    expect(taskA!.taskType).toBe("assessment_activity");
    expect(taskA!.evidence!.actor).toBe("athlete_with_guardian");
    expect(taskA!.timingNote).toMatch(/when your schedule allows/i);
    expect(taskA!.connectionStatus).not.toBe("connected");
    expect(refreshA.developmentHistory).toEqual(firstA.developmentHistory);
    expect(primaryEligibleHandoff(refreshA)!.id).toBe(taskA!.id);
    expect(taskB!.provider).toBe("gamespeed");
    expect(taskB!.taskType).toBe("baseline_measurement");
    expect(taskB!.connectionStatus).toBe("not_connected");

    const serializedA = JSON.stringify(firstA);
    const serializedB = JSON.stringify(planB);
    const serializedCoach = JSON.stringify(coachA);
    expect(serializedA).not.toContain(FAMILY_B.displayName);
    expect(serializedA).not.toContain(FAMILY_B.athleteId);
    expect(serializedA).not.toContain(PRIVATE_BARRIER);
    expect(serializedA).not.toContain(PRIVATE_VIDEO);
    expect(serializedB).not.toContain(FAMILY_A.displayName);
    expect(serializedB).not.toContain("Sharpen my first step");
    expect(serializedB).not.toContain(PRIVATE_VIDEO);
    expect(serializedCoach).not.toContain(PRIVATE_BARRIER);
    expect(coachA.handoffs[0]?.timingNote ?? null).toBeNull();

    const stored = await db
      .select({ athleteId: appReports.athleteId, identityStatus: appReports.identityStatus })
      .from(appReports);
    const linkedToA = stored.filter((row) => row.athleteId === FAMILY_A.athleteId);
    expect(linkedToA).toHaveLength(1);
    expect(stored.some((row) => row.athleteId === FAMILY_B.athleteId)).toBe(false);

    const sha = execSync("git rev-parse HEAD", { encoding: "utf8" }).trim();
    const evidence = {
      sha,
      database: "127.0.0.1/athlete_houze_next_action",
      familyA: {
        task: taskA!.taskLabel,
        type: taskA!.taskType,
        connection: taskA!.connectionStatus,
        actor: taskA!.evidence!.actor,
        history: firstA.developmentHistory,
      },
      familyB: {
        task: taskB!.taskLabel,
        type: taskB!.taskType,
        connection: taskB!.connectionStatus,
      },
      ingest: {
        accepted: accepted.status,
        duplicate: duplicated.status,
        wrongAthlete: wrongResult.status,
        linkedReportsForA: linkedToA.length,
      },
    };
    mkdirSync("/opt/cursor/artifacts", { recursive: true });
    writeFileSync(
      "/opt/cursor/artifacts/one-next-action-persistence.json",
      JSON.stringify(evidence, null, 2),
    );
  });
});
