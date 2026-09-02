import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();

vi.mock("@clerk/nextjs/server", () => ({
  auth: () => authMock(),
  currentUser: () => Promise.resolve(null),
}));
import { mkdir, rm } from "node:fs/promises";
import { authorizeRecruitingBoardSession } from "@/lib/auth/authorize-board-session";
import {
  RECRUITING_BOARD_CLAIM_HEADER,
  createAnonymousAthleteClaim,
  createMemoryOwnershipStore,
  getOwnershipStore,
  useOwnershipStoreForTests,
} from "@/lib/auth";
import { OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import { buildFitMapView } from "@/lib/fitmap/build-fitmap-view";
import { FITMAP_EMPTY_BOARD_COPY, FITMAP_FAILED_BOARD_COPY } from "@/lib/fitmap/copy";
import { containsBannedClaim } from "@/lib/athlete-houze/safety";
import { runRecruitingBoardBuild } from "./build-package";
import { isSafeClientBuildFailure, toClientBuildFailure } from "./build-failure";
import { getAthleteBuildProgressView } from "./build-progress";
import {
  buildLimitedClaimBoardPackage,
  isClaimLimitedBoardSession,
  validateClaimLimitedIntake,
} from "./limited-claim-board";
import { DESIRED_LEVEL_OPTIONS } from "./intake-schema";
import {
  getRecruitingSessionStore,
  resetRecruitingSessionStoreForTests,
} from "./get-session-store";
import {
  __resetOwnedRetryInflightForTests,
  retryOwnedRecruitingBoardBuild,
} from "./retry-owned-recruiting-board-build";
import { gatePackageForClient } from "./safety-gates";
import { resolveRecruitingBoardSessionDir, withFsLockRetry } from "./session-store-fs-path";
import { validateRecruitingEngineModeForRuntime } from "./recruiting-engine-mode";
import { DEV_DEMO_INTAKE } from "./dev-seed-session";
import type { RecruitingIntakeInput } from "./types";

const CLAIM_INTAKE: RecruitingIntakeInput = {
  athleteId: "web-athlete-claimqa",
  position: "WR",
  gradYear: "2027",
  currentLevel: "high_school",
  desiredLevels: DESIRED_LEVEL_OPTIONS.map((option) => option.value),
  statesRegions: ["CA"],
  countryPreference: "US",
  footballType: "tackle",
  urgency: "medium",
  notes: "Synthetic QA notes only",
};

const OWNED_INTAKE: RecruitingIntakeInput = {
  ...DEV_DEMO_INTAKE,
  athleteId: "11111111-1111-4111-8111-111111111111",
};

async function resetTestSessionDir(): Promise<void> {
  const testSessionDir = resolveRecruitingBoardSessionDir();
  await withFsLockRetry(async () => {
    await rm(testSessionDir, { recursive: true, force: true });
    await mkdir(testSessionDir, { recursive: true });
  });
}

describe("claim-limited Recruiting Board build", () => {
  beforeEach(async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "json");
    vi.stubEnv("DATABASE_URL", "");
    vi.stubEnv("RECRUITING_ENGINE_MODE", "external");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_URL", "");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_TOKEN", "");
    resetRecruitingSessionStoreForTests();
    __resetOwnedRetryInflightForTests();
    useOwnershipStoreForTests(createMemoryOwnershipStore());
    authMock.mockReset();
    await resetTestSessionDir();
  });

  afterEach(() => {
    useOwnershipStoreForTests(null);
    resetRecruitingSessionStoreForTests();
    __resetOwnedRetryInflightForTests();
    vi.unstubAllEnvs();
  });

  it("1. claim-authorized limited build completes without athlete_self rights", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(CLAIM_INTAKE, {
      sourceType: "external_engine",
    });
    expect(isClaimLimitedBoardSession(session)).toBe(true);
    await runRecruitingBoardBuild(session.id);
    const latest = await store.loadSession(session.id);
    expect(latest?.status === "completed" || latest?.status === "completed_empty").toBe(
      true,
    );
    expect(latest?.engineInternalErrorCode).toBeNull();
    expect(latest?.package?.outreachDrafts ?? []).toHaveLength(0);
  });

  it("2. claim authorization survives build-status and retry", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(CLAIM_INTAKE, {
      sourceType: "external_engine",
    });
    const ownership = getOwnershipStore();
    const claim = await createAnonymousAthleteClaim(ownership, {
      recruitingSessionId: session.id,
      anonymousAthleteKey: CLAIM_INTAKE.athleteId,
    });
    authMock.mockResolvedValue({ userId: null });
    const request = new Request(
      `https://preview.test/api/recruiting-board/${session.id}/build-status`,
      {
        method: "POST",
        headers: { [RECRUITING_BOARD_CLAIM_HEADER]: claim.claimToken },
      },
    );
    const authorized = await authorizeRecruitingBoardSession(
      session.id,
      "write",
      request,
    );
    expect(authorized.via).toBe("claim");
    const retried = await retryOwnedRecruitingBoardBuild(session.id);
    expect(retried.session.id).toBe(session.id);
    expect(
      retried.session.status === "completed" ||
        retried.session.status === "completed_empty",
    ).toBe(true);
    const afterRetry = await authorizeRecruitingBoardSession(
      session.id,
      "write",
      request,
    );
    expect(afterRetry.via).toBe("claim");
  });

  it("3. unsupported claim-only levels are blocked before a session is created", () => {
    const error = validateClaimLimitedIntake({
      desiredLevels: ["semi_pro", "international", "flag"],
    });
    expect(error?.internal_error_code).toBe(
      "RECRUITING_BOARD_INTAKE_UNSUPPORTED_LEVELS",
    );
    expect(error?.retryable).toBe(false);
    expect(error?.public_error).toMatch(/adjust your level selection/i);
  });

  it("4. missing athlete rights never cause a late generic engine failure", async () => {
    const outcome = buildLimitedClaimBoardPackage(CLAIM_INTAKE);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.package.readmeWeeklyUseMd).toMatch(/limited claim-authorized/i);
    const failure = toClientBuildFailure({
      internalErrorCode: "RECRUITING_ENGINE_EXTERNAL_UNAUTHORIZED",
      publicError: "Recruiting builds are not configured yet. Please try again later.",
      failedStage: "queued",
    });
    expect(failure.failureCode).toBe("engine_unauthorized");
    expect(failure.retryable).toBe(false);
    expect(failure.userMessage).not.toMatch(/unexpected|stack/i);
  });

  it("5. unsupported level combinations return a useful validation error", () => {
    const outcome = buildLimitedClaimBoardPackage({
      ...CLAIM_INTAKE,
      desiredLevels: ["semi_pro"],
    });
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    const failure = toClientBuildFailure({
      internalErrorCode: outcome.error.internal_error_code,
      publicError: outcome.error.public_error,
      failedStage: "queued",
    });
    expect(failure.failureCode).toBe("intake_unsupported");
    expect(failure.nextStep).toBe("adjust_intake");
    expect(failure.retryable).toBe(false);
  });

  it("6. engine-data absence produces completed_empty, not failed", () => {
    const outcome = buildLimitedClaimBoardPackage({
      ...CLAIM_INTAKE,
      desiredLevels: ["college_fbs"],
      statesRegions: ["ZZ"],
      footballType: "flag",
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.empty).toBe(true);
    expect(outcome.package.best25Targets).toHaveLength(0);
  });

  it("7. missing Worker configuration reports a safe operator failure code", () => {
    const modeError = validateRecruitingEngineModeForRuntime("external", {
      RECRUITING_ENGINE_SERVICE_URL: "",
      RECRUITING_ENGINE_SERVICE_TOKEN: "",
    });
    expect(modeError?.internal_error_code).toMatch(/MISSING|NOT_CONFIGURED/);
    const failure = toClientBuildFailure({
      internalErrorCode: modeError?.internal_error_code,
      publicError: modeError?.public_error,
      failedStage: "queued",
    });
    expect(failure.failureCode).toBe("engine_not_configured");
    expect(failure.retryable).toBe(false);
    expect(failure.operatorReference).toBe("board-engine-config");
    expect(isSafeClientBuildFailure(failure)).toBe(true);
  });

  it("8. retryable and non-retryable failures are distinguished", () => {
    const retryable = toClientBuildFailure({
      internalErrorCode: "RECRUITING_ENGINE_EXTERNAL_NETWORK_ERROR",
      failedStage: "building_map",
    });
    const locked = toClientBuildFailure({
      internalErrorCode: "RECRUITING_ENGINE_EXTERNAL_UNAUTHORIZED",
      failedStage: "queued",
    });
    expect(retryable.retryable).toBe(true);
    expect(retryable.nextStep).toBe("retry");
    expect(locked.retryable).toBe(false);
    expect(locked.nextStep).toBe("contact_operator");
  });

  it("9. failed sessions never expose internal errors", () => {
    const failure = toClientBuildFailure({
      internalErrorCode: "RECRUITING_ENGINE_EXTERNAL_UNAUTHORIZED",
      publicError: "postgres connection to DATABASE_URL failed at /Users/ops/engine.ts",
      failedStage: "queued",
    });
    const gated = gatePackageForClient(
      "11111111-1111-4111-8111-111111111111",
      "failed",
      "queued",
      null,
      [],
      failure.userMessage,
      undefined,
      undefined,
      false,
      undefined,
      {
        internalErrorCode: "RECRUITING_ENGINE_EXTERNAL_UNAUTHORIZED",
        athleteId: "web-athlete-claimqa",
      },
    );
    expect(JSON.stringify(gated)).not.toMatch(
      /DATABASE_URL|postgres|\/Users\/|engineInternalErrorCode|web-athlete-claimqa|RECRUITING_ENGINE_EXTERNAL_UNAUTHORIZED/,
    );
    expect(gated.failure?.operatorReference).toBe("board-engine-auth");
    expect(gated.boardKind).toBe("claim_limited");
    expect(isSafeClientBuildFailure(gated.failure!)).toBe(true);
  });

  it("10. authorized athlete-owned builds still complete", async () => {
    vi.stubEnv("RECRUITING_ENGINE_MODE", "dev_seed");
    vi.stubEnv("ENABLE_RECRUITING_BOARD_DEV_SEED", "true");
    const store = getRecruitingSessionStore();
    const session = await store.createSession(OWNED_INTAKE, {
      sourceType: "dev_seed",
    });
    expect(isClaimLimitedBoardSession(session)).toBe(false);
    await runRecruitingBoardBuild(session.id);
    const latest = await store.loadSession(session.id);
    expect(latest?.status).toBe("completed");
    expect((latest?.package?.best25Targets.length ?? 0) > 0).toBe(true);
  });

  it("11b. signed-in claim-only owner can reread without athlete_self; second account is 404", async () => {
    const store = getRecruitingSessionStore();
    const ownership = getOwnershipStore();
    const owner = await ownership.insertUser({
      email: "claim-owner@users.internal.athletehouze",
      fullName: "Claim Owner",
      clerkSubject: "user_claim_owner",
    });
    const session = await store.createSession(CLAIM_INTAKE, {
      sourceType: "external_engine",
      authenticatedOwnerUserId: owner.id,
    });
    authMock.mockResolvedValue({ userId: "user_claim_owner" });
    const allowed = await authorizeRecruitingBoardSession(session.id, "read");
    expect(allowed.via).toBe("authenticated_owner");
    expect(allowed.userId).toBe(owner.id);

    await ownership.insertUser({
      email: "intruder2@users.internal.athletehouze",
      fullName: "Intruder Two",
      clerkSubject: "user_intruder_two",
    });
    authMock.mockResolvedValue({ userId: "user_intruder_two" });
    await expect(
      authorizeRecruitingBoardSession(session.id, "read"),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("11. second-account access remains 404", async () => {
    const store = getRecruitingSessionStore();
    const session = await store.createSession(CLAIM_INTAKE, {
      sourceType: "external_engine",
    });
    const ownership = getOwnershipStore();
    await ownership.insertUser({
      email: "intruder@users.internal.athletehouze",
      fullName: "Intruder",
      clerkSubject: "user_intruder",
    });
    authMock.mockResolvedValue({ userId: "user_intruder" });
    await expect(
      authorizeRecruitingBoardSession(
        session.id,
        "read",
        new Request(`https://preview.test/api/recruiting-board/${session.id}`),
      ),
    ).rejects.toBeInstanceOf(OwnershipAuthorizationError);
  });

  it("12. Recruiting FitMap handles completed_empty and failed boards", () => {
    const sessionId = "22222222-2222-4222-8222-222222222222";
    const empty = buildFitMapView({
      sessionId,
      targets: [],
      boardStatus: "completed_empty",
    });
    const failed = buildFitMapView({
      sessionId,
      targets: [],
      boardStatus: "failed",
    });
    expect(empty.kind).toBe("empty_board");
    expect(failed.kind).toBe("failed_board");
    expect(FITMAP_EMPTY_BOARD_COPY).toMatch(/no targets/i);
    expect(FITMAP_FAILED_BOARD_COPY).toMatch(/did not finish/i);
    expect(containsBannedClaim(FITMAP_FAILED_BOARD_COPY)).toBe(false);
    const progress = getAthleteBuildProgressView({
      status: "failed",
      stage: "queued",
      failure: toClientBuildFailure({
        internalErrorCode: "RECRUITING_ENGINE_EXTERNAL_UNAUTHORIZED",
        failedStage: "queued",
      }),
    });
    expect(progress.isFailed).toBe(true);
    expect(progress.isRunning).toBe(false);
    expect(progress.statusText).not.toBe("Getting started…");
  });
});
