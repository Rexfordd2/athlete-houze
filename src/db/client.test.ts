import { afterEach, describe, expect, it, vi } from "vitest";
import {
  __dbSupportsTransactionsForTests,
  __resetDbClientForTests,
  __shouldUseNeonServerlessForTests,
} from "./client";

describe("db client driver selection", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    __resetDbClientForTests();
  });

  it("uses postgres.js by default in Node test runtime", () => {
    expect(__shouldUseNeonServerlessForTests({})).toBe(false);
  });

  it("uses Neon serverless when CLOUDFLARE_WORKERS is set", () => {
    expect(
      __shouldUseNeonServerlessForTests({ CLOUDFLARE_WORKERS: "1" }),
    ).toBe(true);
  });

  it("honors USE_NEON_SERVERLESS override", () => {
    expect(
      __shouldUseNeonServerlessForTests({ USE_NEON_SERVERLESS: "true" }),
    ).toBe(true);
    expect(
      __shouldUseNeonServerlessForTests({
        CLOUDFLARE_WORKERS: "1",
        USE_NEON_SERVERLESS: "false",
      }),
    ).toBe(false);
  });

  it("disables Drizzle transactions on Neon serverless (Workers claim fallback)", () => {
    expect(__dbSupportsTransactionsForTests({})).toBe(true);
    expect(
      __dbSupportsTransactionsForTests({ CLOUDFLARE_WORKERS: "1" }),
    ).toBe(false);
    expect(
      __dbSupportsTransactionsForTests({ USE_NEON_SERVERLESS: "true" }),
    ).toBe(false);
  });
});
