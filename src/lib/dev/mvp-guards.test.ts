import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  assertAthleteIdAllowed,
  assertDemoMutationsAllowed,
  assertDemoResetAllowed,
  assertDevHealthEnabled,
  assertOperatorUiEnabled,
  assertOperatorCredentialPresented,
  assertParseExistingEnabled,
  assertRecruitingBoardAthleteMutationsAllowed,
  assertRecruitingBoardBuildsAllowed,
  assertRecruitingBoardDevSeedEnabled,
  AthleteIdNotAllowedError,
  DemoMutationBlockedError,
  DemoResetBlockedError,
  DevHealthBlockedError,
  isAthleteIdAllowed,
  isDemoMutationsEnabled,
  isDemoResetEnabled,
  isDevHealthEnabled,
  isOperatorUiEnabled,
  isParseExistingEnabled,
  isRecruitingBoardBuildsEnabled,
  isRecruitingBoardDevSeedEnabled,
  OperatorUiBlockedError,
  ParseExistingBlockedError,
  RecruitingBoardBuildBlockedError,
  RecruitingBoardBuildConfigError,
  RecruitingBoardDevSeedBlockedError,
  redactEnvVarNames,
  redactProductionError,
} from "./mvp-guards";

describe("mvp-guards", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows demo mutations outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(isDemoMutationsEnabled()).toBe(true);
    expect(() => assertDemoMutationsAllowed()).not.toThrow();
  });

  it("blocks demo mutations in production unless explicitly enabled", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", undefined);
    expect(isDemoMutationsEnabled()).toBe(false);
    expect(() => assertDemoMutationsAllowed()).toThrow(DemoMutationBlockedError);
  });

  it("allows demo mutations in production when ENABLE_DEMO_MUTATIONS=true", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "true");
    expect(isDemoMutationsEnabled()).toBe(true);
  });

  it("blocks demo reset unless ENABLE_DEMO_RESET=true", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ENABLE_DEMO_RESET", undefined);
    expect(isDemoResetEnabled()).toBe(false);
    expect(() => assertDemoResetAllowed()).toThrow(DemoResetBlockedError);

    vi.stubEnv("ENABLE_DEMO_RESET", "true");
    expect(isDemoResetEnabled()).toBe(true);
  });

  it("blocks demo mutations in demo_readonly APP_ENV", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("APP_ENV", "demo_readonly");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "true");
    expect(isDemoMutationsEnabled()).toBe(false);
  });

  it("blocks dev health in production unless ENABLE_DEV_HEALTH=true", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEV_HEALTH", undefined);
    expect(isDevHealthEnabled()).toBe(false);
    expect(() => assertDevHealthEnabled()).toThrow(DevHealthBlockedError);
  });

  it("allows dev health in production when ENABLE_DEV_HEALTH=true", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEV_HEALTH", "true");
    expect(isDevHealthEnabled()).toBe(true);
  });

  it("blocks recruiting board dev seed in production unless explicitly enabled", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_RECRUITING_BOARD_DEV_SEED", undefined);
    expect(isRecruitingBoardDevSeedEnabled()).toBe(false);
    expect(() => assertRecruitingBoardDevSeedEnabled()).toThrow(
      RecruitingBoardDevSeedBlockedError,
    );
  });

  it("allows recruiting board dev seed in production when ENABLE_RECRUITING_BOARD_DEV_SEED=true", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_RECRUITING_BOARD_DEV_SEED", "true");
    expect(isRecruitingBoardDevSeedEnabled()).toBe(true);
  });

  it("allows recruiting board builds in production with external+db config without ENABLE_DEMO_MUTATIONS", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", undefined);
    vi.stubEnv("ENABLE_RECRUITING_BOARD_BUILDS", undefined);
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "db");
    vi.stubEnv("RECRUITING_ENGINE_MODE", "external");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_URL", "http://localhost:8787");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_TOKEN", "token");
    expect(isRecruitingBoardBuildsEnabled()).toBe(true);
    expect(() => assertRecruitingBoardBuildsAllowed()).not.toThrow();
    expect(isDemoMutationsEnabled()).toBe(false);
  });

  it("returns config error (not demo mutation) when production build env is incomplete", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", undefined);
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "db");
    vi.stubEnv("RECRUITING_ENGINE_MODE", "external");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_URL", undefined);
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_TOKEN", undefined);
    expect(() => assertRecruitingBoardBuildsAllowed()).toThrow(
      RecruitingBoardBuildConfigError,
    );
  });

  it("blocks recruiting board builds when ENABLE_RECRUITING_BOARD_BUILDS=false", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ENABLE_RECRUITING_BOARD_BUILDS", "false");
    expect(() => assertRecruitingBoardBuildsAllowed()).toThrow(
      RecruitingBoardBuildBlockedError,
    );
  });

  it("allows recruiting board builds on APP_ENV=preview with external+db config", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_ENV", "preview");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "false");
    vi.stubEnv("ENABLE_RECRUITING_BOARD_BUILDS", undefined);
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "db");
    vi.stubEnv("RECRUITING_ENGINE_MODE", "external");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_URL", "http://localhost:8787");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_TOKEN", "token");
    expect(isRecruitingBoardBuildsEnabled()).toBe(true);
    expect(() => assertRecruitingBoardBuildsAllowed()).not.toThrow();
    expect(isDemoMutationsEnabled()).toBe(false);
  });

  it("blocks recruiting board builds on APP_ENV=preview_readonly", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_ENV", "preview_readonly");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "db");
    vi.stubEnv("RECRUITING_ENGINE_MODE", "external");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_URL", "http://localhost:8787");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_TOKEN", "token");
    expect(isRecruitingBoardBuildsEnabled()).toBe(false);
    expect(() => assertRecruitingBoardBuildsAllowed()).toThrow(
      RecruitingBoardBuildBlockedError,
    );
  });

  it("allows athlete board mutations in production without ENABLE_DEMO_MUTATIONS when config is ready", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", undefined);
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "db");
    vi.stubEnv("RECRUITING_ENGINE_MODE", "external");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost/db");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_URL", "http://localhost:8787");
    vi.stubEnv("RECRUITING_ENGINE_SERVICE_TOKEN", "token");
    expect(() => assertRecruitingBoardAthleteMutationsAllowed()).not.toThrow();
  });

  it("CLI recruiting-board:dev-seed uses the shared seed path and production guard", () => {
    const source = readFileSync(
      path.join(process.cwd(), "scripts/recruiting-board-dev-seed.ts"),
      "utf8",
    );
    expect(source).toContain("assertRecruitingBoardDevSeedEnabled");
    expect(source).toContain("createDevSeedRecruitingBoardSession");
    expect(source).toContain("server-only");
    expect(source).toContain("DEV DEMO SESSION");
    expect(source).toContain("drafts");
    expect(source).toContain("boardHref");
    expect(source).toContain("planHref");
  });

  it("redacts env var names in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(redactEnvVarNames(["DATABASE_URL", "OPENAI_API_KEY"])).toEqual([
      "[redacted]",
      "[redacted]",
    ]);
  });

  it("preserves env var names outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(redactEnvVarNames(["DATABASE_URL"])).toEqual(["DATABASE_URL"]);
  });

  it("redacts raw database errors in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(
      redactProductionError(new Error("postgres connection to DATABASE_URL failed")),
    ).toBe("Operation failed");
  });

  it("keeps safe user-facing errors in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(
      redactProductionError(new Error("Action is already completed")),
    ).toBe("Action is already completed");
  });

  it("blocks operator UI in production by default", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_OPERATOR_UI", undefined);
    vi.stubEnv("OPERATOR_ACCESS_TOKEN", undefined);
    vi.stubEnv("APP_ENV", undefined);
    expect(isOperatorUiEnabled()).toBe(false);
    expect(() => assertOperatorUiEnabled()).toThrow(OperatorUiBlockedError);
  });

  it("allows operator UI in production when ENABLE_OPERATOR_UI=true", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_OPERATOR_UI", "true");
    expect(isOperatorUiEnabled()).toBe(true);
  });

  it("allows operator UI via matching OPERATOR_ACCESS_TOKEN", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_OPERATOR_UI", undefined);
    vi.stubEnv("OPERATOR_ACCESS_TOKEN", "secret-op-token");
    expect(isOperatorUiEnabled({ token: "wrong" })).toBe(false);
    expect(isOperatorUiEnabled({ token: "secret-op-token" })).toBe(true);
    expect(
      isOperatorUiEnabled({ headerToken: "secret-op-token" }),
    ).toBe(true);
  });

  it("does not treat ENABLE_OPERATOR_UI as an operator credential", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_OPERATOR_UI", "true");
    vi.stubEnv("OPERATOR_ACCESS_TOKEN", "secret-op-token");
    expect(isOperatorUiEnabled()).toBe(true);
    expect(() => assertOperatorCredentialPresented()).toThrow(
      OperatorUiBlockedError,
    );
    expect(() =>
      assertOperatorCredentialPresented({ token: "secret-op-token" }),
    ).not.toThrow();
  });

  it("blocks parse-existing in production unless enabled", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_PARSE_EXISTING", undefined);
    expect(isParseExistingEnabled()).toBe(false);
    expect(() => assertParseExistingEnabled()).toThrow(ParseExistingBlockedError);

    vi.stubEnv("ENABLE_PARSE_EXISTING", "true");
    expect(isParseExistingEnabled()).toBe(true);
  });

  it("allowlists demo athlete id for mutations", () => {
    vi.stubEnv("DEMO_ATHLETE_ID", "00000000-0000-4000-8000-000000000001");
    vi.stubEnv("ALLOWED_ATHLETE_IDS", undefined);
    expect(isAthleteIdAllowed("00000000-0000-4000-8000-000000000001")).toBe(
      true,
    );
    expect(isAthleteIdAllowed("11111111-1111-4111-8111-111111111111")).toBe(
      false,
    );
    expect(() =>
      assertAthleteIdAllowed("11111111-1111-4111-8111-111111111111"),
    ).toThrow(AthleteIdNotAllowedError);
  });

  it("parse-existing route asserts the production guard", () => {
    const source = readFileSync(
      path.join(
        process.cwd(),
        "src/app/api/recruiting-board/parse-existing/route.ts",
      ),
      "utf8",
    );
    expect(source).toContain("assertParseExistingEnabled");
    expect(source).toContain("checkRateLimit");
  });
  it("never leaks SQL, internal ids, or safe-message suffixes in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(
      redactProductionError(
        new Error(
          'insert into "athlete_guardian_relationships" ("athlete_id") values ("web-athlete-secret")',
        ),
        "Could not save family workspace.",
      ),
    ).toBe("Could not save family workspace.");
    expect(
      redactProductionError(
        new Error("Invalid payload: athlete_id=private-id"),
        "Could not save family workspace.",
      ),
    ).toBe("Could not save family workspace.");
  });

  it("keeps claim-owned family workspaces out of the ownership relationship lookup", () => {
    const source = readFileSync(
      path.join(
        process.cwd(),
        "src/app/api/recruiting-board/[sessionId]/fitmap/family/route.ts",
      ),
      "utf8",
    );
    expect(source).toContain('if (access.via !== "ownership") return "athlete"');
    expect(source).not.toContain("resolveActor(access.userId, access.athleteId)");
  });

});
