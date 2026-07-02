import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertDemoMutationsAllowed,
  assertDevHealthEnabled,
  DemoMutationBlockedError,
  DevHealthBlockedError,
  isDemoMutationsEnabled,
  isDevHealthEnabled,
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
});
