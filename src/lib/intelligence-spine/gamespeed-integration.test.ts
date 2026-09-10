import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { DbExecutor } from "@/db/client";
import {
  authenticateAppReportRequest,
  assertSourceScopeMatchesPayload,
  buildGamespeedRoundReport,
  buildSourceConnectivity,
  completeGamespeedConnect,
  gamespeedRoundFixture,
  ingestAppReport,
  resolveAthleteIdentity,
  setGamespeedEvidencePassportApproval,
  signAppReportBody,
  upsertConsentedIdentity,
  validateAppReport,
} from "@/lib/intelligence-spine";
import { isPassportShareSafe } from "@/lib/athlete-graph/passport-allowlist";
import { sendGamespeedAppReport } from "../../../integrations/gamespeed-reporter/report-to-houze";

const CANARY_ATHLETE = "00000000-0000-4000-8000-00000000ca11";
const OTHER_ATHLETE = "00000000-0000-4000-8000-00000000beef";
const GS_USER = "11111111-1111-4111-8111-111111111111";

function scriptedDb(selectQueue: unknown[][]): {
  db: DbExecutor;
  recorded: {
    inserts: Record<string, unknown>[];
    updates: Record<string, unknown>[];
  };
} {
  const recorded = { inserts: [] as Record<string, unknown>[], updates: [] as Record<string, unknown>[] };
  let selectCall = 0;
  const nextRows = () => selectQueue[selectCall++] ?? [];
  const selectChain = () => {
    const thenable = {
      from: () => thenable,
      where: () => thenable,
      orderBy: () => thenable,
      limit: () => Promise.resolve(nextRows()),
      then: (resolve: (v: unknown) => unknown) => resolve(nextRows()),
    };
    return thenable;
  };
  const db = {
    select: () => selectChain(),
    insert: () => ({
      values: (values: Record<string, unknown>) => {
        recorded.inserts.push(values);
        return {
          onConflictDoNothing: () => ({
            returning: () => Promise.resolve([{ id: "row-1", ...values }]),
          }),
          returning: () => Promise.resolve([{ id: "row-1", ...values }]),
        };
      },
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        recorded.updates.push(values);
        return {
          where: () => ({
            returning: () => Promise.resolve([{ id: "upd-1", ...values }]),
            then: (resolve: (v: unknown) => unknown) => resolve(undefined),
          }),
        };
      },
    }),
  } as unknown as DbExecutor;
  return { db, recorded };
}

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  delete process.env.APP_REPORT_TOKEN_GAMESPEED;
  delete process.env.APP_REPORT_HMAC_SECRET_GAMESPEED;
  delete process.env.APP_REPORT_TOKEN;
  delete process.env.APP_REPORT_HMAC_SECRET;
});

describe("GameSpeed source-scoped authentication", () => {
  it("rejects a gamespeed payload authenticated with the shared token", () => {
    process.env.APP_REPORT_TOKEN = "shared-token-value-32chars-min!!!!";
    const body = JSON.stringify(gamespeedRoundFixture());
    const auth = authenticateAppReportRequest({
      authorizationHeader: "Bearer shared-token-value-32chars-min!!!!",
      signatureHeader: null,
      timestampHeader: null,
      rawBody: body,
    });
    expect(auth.ok).toBe(true);
    if (!auth.ok) return;
    expect(auth.sourceScope).toBe("shared");
    const scope = assertSourceScopeMatchesPayload({
      sourceScope: auth.sourceScope,
      payloadSourceApp: "gamespeed",
    });
    expect(scope.ok).toBe(false);
    if (!scope.ok) expect(scope.errorCode).toBe("SOURCE_SCOPE_REQUIRED");
  });

  it("accepts HMAC signed with the GameSpeed secret and X-AH-Source", () => {
    const secret = "gamespeed-hmac-secret-32chars!!!!";
    process.env.APP_REPORT_HMAC_SECRET_GAMESPEED = secret;
    const body = JSON.stringify(gamespeedRoundFixture());
    const ts = Math.floor(Date.now() / 1000);
    const sig = `sha256=${signAppReportBody(body, ts, secret)}`;
    const auth = authenticateAppReportRequest({
      authorizationHeader: null,
      signatureHeader: sig,
      timestampHeader: String(ts),
      sourceHeader: "gamespeed",
      rawBody: body,
    });
    expect(auth.ok).toBe(true);
    if (auth.ok) {
      expect(auth.mode).toBe("hmac");
      expect(auth.sourceScope).toBe("gamespeed");
    }
    expect(
      assertSourceScopeMatchesPayload({
        sourceScope: "gamespeed",
        payloadSourceApp: "gamespeed",
      }).ok,
    ).toBe(true);
  });

  it("rejects a replayed HMAC outside the 300s window", () => {
    const secret = "gamespeed-hmac-secret-32chars!!!!";
    process.env.APP_REPORT_HMAC_SECRET_GAMESPEED = secret;
    const body = JSON.stringify(gamespeedRoundFixture());
    const ts = Math.floor(Date.now() / 1000) - 10_000;
    const sig = `sha256=${signAppReportBody(body, ts, secret)}`;
    const auth = authenticateAppReportRequest({
      authorizationHeader: null,
      signatureHeader: sig,
      timestampHeader: String(ts),
      sourceHeader: "gamespeed",
      rawBody: body,
      nowMs: Date.now(),
    });
    expect(auth.ok).toBe(false);
    if (!auth.ok) expect(auth.errorCode).toBe("AUTH_REPLAY");
  });

  it("does not treat a claimed Houze athlete id as source-scoped proof", () => {
    const fixture = gamespeedRoundFixture({ athleteId: CANARY_ATHLETE });
    expect(fixture.athleteId).toBe(CANARY_ATHLETE);
    const scope = assertSourceScopeMatchesPayload({
      sourceScope: "shared",
      payloadSourceApp: "gamespeed",
    });
    expect(scope.ok).toBe(false);
  });
});

describe("GameSpeed saved-round payload", () => {
  it("copies saved values and units without inventing combine scores", () => {
    const occurred = "2026-09-10T12:00:00.000Z";
    const report = buildGamespeedRoundReport(
      {
        user_id: GS_USER,
        client_round_id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
        round_ts: occurred,
        mode: "reactionBenchmark",
        mode_name: "Reaction Benchmark",
        sport: "football",
        score: 84,
        misses: 3,
        accuracy: 91,
        best_streak: 12,
        median_reaction_time_ms: 240,
        benchmark_score: 70,
      },
      { reportedAt: "2026-09-10T12:00:01.000Z", environment: "test" },
    );
    expect(validateAppReport(report).ok).toBe(true);
    expect(report.payload.metrics.score).toBe(84);
    expect(report.payload.metrics.accuracy).toBe(91);
    expect(report.units.accuracy).toBe("percent");
    expect(report.units.median_reaction_time_ms).toBe("ms");
    expect(report.occurredAt).toBe(occurred);
    expect("athleteId" in report).toBe(false);
    expect(JSON.stringify(report)).not.toContain("acceleration");
  });
});

describe("GameSpeed ingest identity and evidence", () => {
  it("leaves a pending mapping unresolved and does not persist Graph evidence", async () => {
    const fixture = gamespeedRoundFixture({
      externalAthleteId: GS_USER,
    });
    delete (fixture as { athleteId?: string }).athleteId;
    const { db, recorded } = scriptedDb([[], []]);
    const result = await ingestAppReport(db, {
      rawBody: JSON.stringify(fixture),
      parsedJson: fixture,
    });
    expect(result.status).toBe("unresolved");
    if (result.status !== "rejected") {
      expect(result.athleteId).toBeNull();
    }
    expect(
      recorded.inserts.some((row) => row.title === "GameSpeed practice round (app-recorded, not verified football performance)"),
    ).toBe(false);
  });

  it("does not auto-link a claimed Houze athlete id", async () => {
    const { db, recorded } = scriptedDb([[], [{ id: CANARY_ATHLETE }]]);
    const resolution = await resolveAthleteIdentity(db, {
      sourceApp: "gamespeed",
      externalAthleteId: GS_USER,
      claimedAthleteId: CANARY_ATHLETE,
    });
    expect(resolution.status).toBe("unresolved");
    expect(recorded.inserts).toHaveLength(0);
  });

  it("persists private evidence for a consented linked round", async () => {
    const fixture = gamespeedRoundFixture({
      externalAthleteId: GS_USER,
    });
    const { db, recorded } = scriptedDb([
      [],
      [{ id: "map-1", athleteId: CANARY_ATHLETE, status: "linked" }],
      [],
      [],
    ]);
    const result = await ingestAppReport(db, {
      rawBody: JSON.stringify(fixture),
      parsedJson: fixture,
    });
    expect(result.status).toBe("accepted");
    if (result.status !== "rejected") {
      expect(result.athleteId).toBe(CANARY_ATHLETE);
    }
    const evidence = recorded.inserts.find((row) => row.kind === "metric");
    expect(evidence?.visibility).toBe("athlete_private");
    expect(evidence?.approvalStatus).toBe("draft");
    expect(evidence?.athleteId).toBe(CANARY_ATHLETE);
    expect(isPassportShareSafe({
      visibility: "athlete_private",
      approvalStatus: "draft",
      archivedAt: null,
    })).toBe(false);
  });

  it("keeps a disconnected mapping from attaching new rounds", async () => {
    const { db } = scriptedDb([
      [{ id: "map-1", athleteId: CANARY_ATHLETE, status: "disconnected" }],
    ]);
    const resolution = await resolveAthleteIdentity(db, {
      sourceApp: "gamespeed",
      externalAthleteId: GS_USER,
    });
    expect(resolution.status).toBe("unresolved");
    if (resolution.status === "unresolved") {
      expect(resolution.reason).toBe("disconnected");
    }
  });

  it("flags a wrong-account claim as conflict", async () => {
    const { db, recorded } = scriptedDb([
      [{ id: "map-1", athleteId: CANARY_ATHLETE, status: "linked" }],
    ]);
    const resolution = await resolveAthleteIdentity(db, {
      sourceApp: "gamespeed",
      externalAthleteId: GS_USER,
      claimedAthleteId: OTHER_ATHLETE,
    });
    expect(resolution.status).toBe("conflict");
    expect(recorded.updates[0]?.status).toBe("conflict");
  });

  it("reconnects the same GameSpeed user after disconnect", async () => {
    const { db, recorded } = scriptedDb([
      [
        {
          id: "map-1",
          athleteId: CANARY_ATHLETE,
          status: "disconnected",
          linkedByUserId: null,
          backfillConsentedAt: null,
        },
      ],
    ]);
    const result = await upsertConsentedIdentity(db, {
      athleteId: CANARY_ATHLETE,
      sourceApp: "gamespeed",
      externalAthleteId: GS_USER,
      linkedBy: "gamespeed_connect",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.reconnected).toBe(true);
    expect(recorded.updates[0]?.status).toBe("linked");
    expect(recorded.updates[0]?.disconnectedAt).toBeNull();
  });

  it("does not include private GameSpeed evidence on Passport until approval", async () => {
    const { db, recorded } = scriptedDb([
      [
        {
          id: "ev-1",
          athleteId: CANARY_ATHLETE,
          metadata: { sourceApp: "gamespeed" },
          recordedByLabel: "GameSpeed",
          sourceEntityType: "app_report",
          sourceEntityId: "report-1",
        },
      ],
      [{ id: "report-1", consent: { sharingScope: "internal" } }],
    ]);
    const result = await setGamespeedEvidencePassportApproval(db, {
      athleteId: CANARY_ATHLETE,
      evidenceId: "ev-1",
      approve: true,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.passportEligible).toBe(true);
      expect(result.visibility).toBe("share_safe_passport");
    }
    expect(recorded.updates[0]?.approvalStatus).toBe("approved");
  });
});

describe("GameSpeed connectivity honesty", () => {
  it("stays Disabled without source-scoped credentials even if shared ingest is on", () => {
    const connectivity = buildSourceConnectivity({
      credentialsConfigured: true,
      gamespeedScopedConfigured: false,
      sync: [
        {
          sourceApp: "gamespeed",
          reportCount: 2,
          lastSuccessAt: new Date().toISOString(),
          stale: false,
        },
      ],
    });
    expect(connectivity.find((c) => c.sourceApp === "gamespeed")?.status).toBe(
      "Disabled",
    );
  });

  it("does not mark Connected for pending mapping or zero linked rounds", () => {
    const pending = buildSourceConnectivity({
      credentialsConfigured: true,
      gamespeedScopedConfigured: true,
      connections: [{ sourceApp: "gamespeed", status: "pending" }],
      sync: [{ sourceApp: "gamespeed", reportCount: 0, lastSuccessAt: null, stale: true }],
    });
    expect(pending.find((c) => c.sourceApp === "gamespeed")?.status).toBe(
      "Not connected",
    );

    const linkedNoRounds = buildSourceConnectivity({
      credentialsConfigured: true,
      gamespeedScopedConfigured: true,
      connections: [{ sourceApp: "gamespeed", status: "linked" }],
      sync: [{ sourceApp: "gamespeed", reportCount: 0, lastSuccessAt: null, stale: true }],
    });
    expect(linkedNoRounds.find((c) => c.sourceApp === "gamespeed")?.status).toBe(
      "Not connected",
    );
  });

  it("marks Connected only after a consented mapping and a linked round", () => {
    const connectivity = buildSourceConnectivity({
      credentialsConfigured: true,
      gamespeedScopedConfigured: true,
      connections: [{ sourceApp: "gamespeed", status: "linked" }],
      sync: [
        {
          sourceApp: "gamespeed",
          reportCount: 1,
          lastSuccessAt: "2026-09-10T12:00:00.000Z",
          stale: false,
        },
      ],
    });
    expect(connectivity.find((c) => c.sourceApp === "gamespeed")?.status).toBe(
      "Connected",
    );
  });

  it("returns Not connected after disconnect even if old reports exist", () => {
    const connectivity = buildSourceConnectivity({
      credentialsConfigured: true,
      gamespeedScopedConfigured: true,
      connections: [{ sourceApp: "gamespeed", status: "disconnected" }],
      sync: [
        {
          sourceApp: "gamespeed",
          reportCount: 4,
          lastSuccessAt: "2026-09-01T00:00:00.000Z",
          stale: false,
        },
      ],
    });
    expect(connectivity.find((c) => c.sourceApp === "gamespeed")?.status).toBe(
      "Not connected",
    );
  });
});

describe("GameSpeed reporter retries and duplicates", () => {
  it("retries a temporary outage then succeeds without duplicating the payload", async () => {
    const row = {
      user_id: GS_USER,
      client_round_id: "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff",
      round_ts: "2026-09-10T12:00:00.000Z",
      mode: "quickTap",
      mode_name: "Quick Tap",
      sport: "football",
      score: 40,
      misses: 2,
      accuracy: 80,
      best_streak: 6,
      median_reaction_time_ms: null,
      benchmark_score: null,
    };
    const report = buildGamespeedRoundReport(row, {
      reportedAt: "2026-09-10T12:00:02.000Z",
      environment: "test",
    });
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      if (calls === 1) {
        return new Response("unavailable", { status: 503 });
      }
      return new Response(JSON.stringify({ status: "accepted", duplicate: false }), {
        status: 201,
      });
    };
    const result = await sendGamespeedAppReport(report, {
      endpoint: "https://athletehouze.com/api/app-reports",
      hmacSecret: "gamespeed-hmac-secret-32chars!!!!",
      fetchImpl,
      maxAttempts: 3,
    });
    expect(result.ok).toBe(true);
    expect(calls).toBe(2);
    if (result.ok) expect(result.attempts).toBe(2);
  });

  it("treats an idempotent 200 duplicate as success and does not retry", async () => {
    const report = buildGamespeedRoundReport(
      {
        user_id: GS_USER,
        client_round_id: "cccccccc-dddd-4eee-8fff-000000000001",
        round_ts: "2026-09-10T12:00:00.000Z",
        mode: "quickTap",
        mode_name: "Quick Tap",
        sport: "football",
        score: 11,
        misses: 1,
        accuracy: 70,
        best_streak: 3,
        median_reaction_time_ms: null,
        benchmark_score: null,
      },
      { reportedAt: "2026-09-10T12:00:03.000Z", environment: "test" },
    );
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      return new Response(JSON.stringify({ status: "duplicated", duplicate: true }), {
        status: 200,
      });
    };
    const result = await sendGamespeedAppReport(report, {
      endpoint: "https://athletehouze.com/api/app-reports",
      token: "gamespeed-token",
      fetchImpl,
    });
    expect(result.ok).toBe(true);
    expect(calls).toBe(1);
    if (result.ok) expect(result.duplicate).toBe(true);
  });

  it("does not retry a permanent 401", async () => {
    const report = gamespeedRoundFixture();
    let calls = 0;
    const fetchImpl: typeof fetch = async () => {
      calls += 1;
      return new Response(JSON.stringify({ code: "AUTH_INVALID" }), { status: 401 });
    };
    const result = await sendGamespeedAppReport(report, {
      endpoint: "https://athletehouze.com/api/app-reports",
      token: "wrong",
      fetchImpl,
    });
    expect(result.ok).toBe(false);
    expect(calls).toBe(1);
    if (!result.ok) expect(result.permanent).toBe(true);
  });
});

describe("GameSpeed reporter HMAC header", () => {
  it("signs timestamp.body the same way Houze verifies", () => {
    const secret = "gamespeed-hmac-secret-32chars!!!!";
    const body = JSON.stringify(gamespeedRoundFixture());
    const ts = 1_778_000_000;
    const expected = createHmac("sha256", secret)
      .update(`${ts}.`)
      .update(body)
      .digest("hex");
    expect(signAppReportBody(body, ts, secret)).toBe(expected);
  });
});

describe("GameSpeed connect ownership", () => {
  it("binds the GameSpeed user from the server body, not a claimed Houze athlete id", async () => {
    const code = "AHGS-ABCDEFGH";
    const codeHash = createHash("sha256")
      .update(`gamespeed-connect:${code}`)
      .digest("hex");
    const { db, recorded } = scriptedDb([
      [
        {
          id: "intent-1",
          athleteId: CANARY_ATHLETE,
          codeHash,
          expiresAt: new Date(Date.now() + 60_000),
          consumedAt: null,
        },
      ],
      [],
      [],
    ]);
    const result = await completeGamespeedConnect(db, {
      connectCode: code,
      externalAthleteId: GS_USER,
      backfillConsented: false,
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.athleteId).toBe(CANARY_ATHLETE);
    expect(recorded.inserts[0]?.athleteId).toBe(CANARY_ATHLETE);
    expect(recorded.inserts[0]?.externalAthleteId).toBe(GS_USER);
    const completeLink = readFileSync(
      path.join(process.cwd(), "src/app/api/integrations/gamespeed/complete-link/route.ts"),
      "utf8",
    );
    expect(completeLink).toContain(".strict()");
    expect(completeLink).not.toMatch(/athleteId: z\.string/);
  });

  it("rejects a live mapping claimed by a different Houze athlete", async () => {
    const { db, recorded } = scriptedDb([
      [
        {
          id: "map-1",
          athleteId: CANARY_ATHLETE,
          status: "linked",
        },
      ],
    ]);
    const result = await upsertConsentedIdentity(db, {
      athleteId: OTHER_ATHLETE,
      sourceApp: "gamespeed",
      externalAthleteId: GS_USER,
      linkedBy: "gamespeed_connect",
    });
    expect(result.ok).toBe(false);
    expect(recorded.updates[0]?.status).toBe("conflict");
  });

  it("allows the same GameSpeed user to remap after disconnect", async () => {
    const { db, recorded } = scriptedDb([
      [
        {
          id: "map-1",
          athleteId: CANARY_ATHLETE,
          status: "disconnected",
          linkedByUserId: null,
          backfillConsentedAt: null,
        },
      ],
    ]);
    const result = await upsertConsentedIdentity(db, {
      athleteId: OTHER_ATHLETE,
      sourceApp: "gamespeed",
      externalAthleteId: GS_USER,
      linkedBy: "gamespeed_connect",
    });
    expect(result.ok).toBe(true);
    expect(recorded.updates[0]?.athleteId).toBe(OTHER_ATHLETE);
    expect(recorded.updates[0]?.status).toBe("linked");
  });
});

describe("GameSpeed private-by-default ingest", () => {
  it("forces internal sharing scope even if the sender claims share_safe", async () => {
    const fixture = gamespeedRoundFixture({
      externalAthleteId: GS_USER,
      consent: { athleteConsent: true, sharingScope: "share_safe" },
    });
    const { db, recorded } = scriptedDb([
      [],
      [{ id: "map-1", athleteId: CANARY_ATHLETE, status: "linked" }],
      [],
      [],
    ]);
    const result = await ingestAppReport(db, {
      rawBody: JSON.stringify(fixture),
      parsedJson: fixture,
    });
    expect(result.status).toBe("accepted");
    const reportInsert = recorded.inserts.find((row) => row.eventType === "gamespeed.round.completed");
    expect((reportInsert?.consent as { sharingScope?: string })?.sharingScope).toBe("internal");
    const evidence = recorded.inserts.find((row) => row.kind === "metric");
    expect(evidence?.visibility).toBe("athlete_private");
  });
});

describe("GameSpeed client contract", () => {
  it("does not import spine secrets into the Houze GameSpeed connection card", () => {
    const card = readFileSync(
      path.join(process.cwd(), "src/components/dashboard/GameSpeedConnectionCard.tsx"),
      "utf8",
    );
    expect(card).toContain('"use client"');
    expect(card).not.toContain("@/lib/intelligence-spine");
    expect(card).not.toMatch(/APP_REPORT_TOKEN|HMAC_SECRET/);
  });
});
