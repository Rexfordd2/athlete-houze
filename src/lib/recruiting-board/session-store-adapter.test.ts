import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { gatePackageForClient, sanitizePackageForClient } from "./safety-gates";
import { buildSessionResumeSummary } from "./session-resume";
import {
  getRecruitingSessionStore,
  resetRecruitingSessionStoreForTests,
} from "./get-session-store";
import { resolveRecruitingBoardSessionDir } from "./session-store-fs-path";
import { createDefaultWeeklyTracker } from "./weekly-tracker";
import type { ParsedWeeklyPackage, RecruitingBoardSession, RecruitingTarget } from "./types";

function testSessionDir(): string {
  return resolveRecruitingBoardSessionDir();
}

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "org-1-1",
    athleteId: "athlete-adapter-test",
    organizationId: "org-1",
    organizationName: "Adapter Test University",
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "",
    expansionTier: "nearby_fit",
    fitReason: "Strong fit in TX region",
    whyRecommended: "",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

function makePackage(overrides: Partial<ParsedWeeklyPackage> = {}): ParsedWeeklyPackage {
  return {
    parsedAt: new Date().toISOString(),
    best25Targets: [makeTarget()],
    additional75Targets: [],
    outreachDrafts: [],
    missingProof: [],
    pathwaySummary: null,
    targetExpansionReportMd: "INTERNAL expansion report — do not leak",
    readmeWeeklyUseMd: "INTERNAL readme — do not leak",
    ...overrides,
  };
}

describe("json session store adapter", () => {
  beforeEach(async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "json");
    vi.stubEnv("DATABASE_URL", "");
    resetRecruitingSessionStoreForTests();
    await mkdir(testSessionDir(), { recursive: true });
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    resetRecruitingSessionStoreForTests();
  });

  it("persists verification through the adapter", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession({
      athleteId: "athlete-adapter-test",
      position: "WR",
      gradYear: "2027",
      currentLevel: "high_school",
      desiredLevels: ["college_fcs"],
      statesRegions: ["TX"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "medium",
    });

    await store.saveParsedPackage(session.id, makePackage());

    const verified = await store.updateTargetVerification(session.id, {
      targetId: "org-1-1",
      sourceUrl: "https://example.edu/football",
      verifiedAt: new Date().toISOString(),
      note: "Opened staff directory",
    });

    expect(verified).not.toBeNull();
    expect(verified!.verifications).toHaveLength(1);
    expect(verified!.verifications[0]?.targetId).toBe("org-1-1");

    const reloaded = await store.getSession(session.id);
    expect(reloaded?.verifications).toHaveLength(1);
    expect(reloaded?.verifications[0]?.sourceUrl).toBe("https://example.edu/football");
  });

  it("builds resume summary through the adapter without leaking internals", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession({
      athleteId: "athlete-adapter-test",
      position: "QB",
      gradYear: "2028",
      currentLevel: "high_school",
      desiredLevels: ["college_d2"],
      statesRegions: ["CA"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "high",
    });

    await store.saveParsedPackage(session.id, makePackage());
    await store.updateTargetVerification(session.id, {
      targetId: "org-1-1",
      sourceUrl: "https://example.edu/football",
      verifiedAt: new Date().toISOString(),
    });

    const summary = await store.getResumeSummary(session.id);
    expect(summary).not.toBeNull();
    expect(summary!.sessionId).toBe(session.id);
    expect(summary!.position).toBe("QB");
    expect(summary!.verifiedCount).toBe(1);
    expect(JSON.stringify(summary)).not.toMatch(/INTERNAL|readmeWeeklyUseMd|targetExpansionReportMd|\.data|\.json/i);
  });

  it("keeps client payloads sanitized after adapter persistence", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession({
      athleteId: "athlete-adapter-test",
      position: "LB",
      gradYear: "2027",
      currentLevel: "high_school",
      desiredLevels: ["college_fcs"],
      statesRegions: ["TX"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "medium",
    });

    const pkg = makePackage();
    await store.saveParsedPackage(session.id, pkg);
    const reloaded = await store.loadSession(session.id);
    expect(reloaded?.package?.readmeWeeklyUseMd).toContain("INTERNAL");

    const sanitized = sanitizePackageForClient(reloaded!.package!);
    expect(sanitized).not.toBeNull();
    expect(sanitized).not.toHaveProperty("readmeWeeklyUseMd");
    expect(sanitized).not.toHaveProperty("targetExpansionReportMd");

    const gated = gatePackageForClient(
      reloaded!.id,
      reloaded!.status,
      reloaded!.stage,
      reloaded!.package,
      reloaded!.verifications,
      reloaded!.error,
      reloaded!.weeklyTracker,
      reloaded!.targetStatuses,
    );
    expect(gated.package).not.toHaveProperty("readmeWeeklyUseMd");
    expect(gated.package).not.toHaveProperty("targetExpansionReportMd");
    expect(JSON.stringify(gated)).not.toMatch(/INTERNAL/);
  });

  it("preserves sourceType across saveSession and saveParsedPackage", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(
      {
        athleteId: "athlete-source-type",
        position: "WR",
        gradYear: "2027",
        currentLevel: "high_school",
        desiredLevels: ["college_fcs"],
        statesRegions: ["TX"],
        countryPreference: "US",
        footballType: "tackle",
        urgency: "medium",
      },
      { sourceType: "external_engine" },
    );

    expect(session.sourceType).toBe("external_engine");
    session.externalJobId = "job-ext-1";
    session.engineMode = "external";
    session.engineStatus = "running";
    session.status = "running";
    await store.saveSession(session);

    const mid = await store.loadSession(session.id);
    expect(mid?.sourceType).toBe("external_engine");
    expect(mid?.externalJobId).toBe("job-ext-1");

    await store.saveParsedPackage(session.id, makePackage());
    const done = await store.loadSession(session.id);
    expect(done?.sourceType).toBe("external_engine");
    expect(done?.status).toBe("completed");
  });

  it("preserves local_engine and dev_seed sourceType on saveParsedPackage", async () => {
    const store = getRecruitingSessionStore();
    const local = await store.createSession(
      {
        athleteId: "athlete-local-source",
        position: "QB",
        gradYear: "2028",
        currentLevel: "high_school",
        desiredLevels: ["college_d2"],
        statesRegions: ["CA"],
        countryPreference: "US",
        footballType: "tackle",
        urgency: "high",
      },
      { sourceType: "local_engine" },
    );
    await store.saveParsedPackage(local.id, makePackage());
    expect((await store.loadSession(local.id))?.sourceType).toBe("local_engine");

    const seed = await store.createSession(
      {
        athleteId: "athlete-seed-source",
        position: "LB",
        gradYear: "2027",
        currentLevel: "high_school",
        desiredLevels: ["college_fcs"],
        statesRegions: ["TX"],
        countryPreference: "US",
        footballType: "tackle",
        urgency: "medium",
      },
      { sourceType: "dev_seed" },
    );
    await store.saveParsedPackage(seed.id, makePackage());
    const reloaded = await store.loadSession(seed.id);
    expect(reloaded?.sourceType).toBe("dev_seed");
    expect(reloaded?.isDevDemo).toBe(true);
  });

  it(
    "lists recent sessions through the adapter",
    async () => {
      const store = getRecruitingSessionStore();
      const created = await store.createSession({
        athleteId: `athlete-list-${randomUUID().slice(0, 8)}`,
        position: "WR",
        gradYear: "2027",
        currentLevel: "high_school",
        desiredLevels: ["college_fcs"],
        statesRegions: ["TX"],
        countryPreference: "US",
        footballType: "tackle",
        urgency: "medium",
      });

      const recent = await store.listRecentSessions({
        athleteId: created.intake.athleteId,
        limit: 5,
      });
      expect(recent.some((item) => item.id === created.id)).toBe(true);
    },
    20_000,
  );

  it("resume summary helper matches adapter output shape", async () => {
    const now = new Date().toISOString();
    const session: RecruitingBoardSession = {
      id: "resume-shape-test",
      status: "completed",
      stage: "done",
      createdAt: now,
      updatedAt: now,
      intake: {
        athleteId: "athlete-1",
        position: "WR",
        gradYear: "2027",
        currentLevel: "high_school",
        desiredLevels: ["college_fcs"],
        statesRegions: ["TX"],
        countryPreference: "US",
        footballType: "tackle",
        urgency: "medium",
      },
      jobLog: [],
      package: makePackage(),
      verifications: [],
      weeklyTracker: createDefaultWeeklyTracker(),
    };

    const dir = testSessionDir();
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, `${session.id}.json`),
      JSON.stringify(session, null, 2),
      "utf8",
    );

    const store = getRecruitingSessionStore();
    const fromAdapter = await store.getResumeSummary(session.id);
    const fromHelper = buildSessionResumeSummary(session);
    expect(fromAdapter?.sessionId).toBe(fromHelper.sessionId);
    expect(fromAdapter?.position).toBe(fromHelper.position);
    expect(fromAdapter?.boardHref).toBe(fromHelper.boardHref);

    await rm(path.join(dir, `${session.id}.json`), { force: true });
  });
});
