import { afterEach, describe, expect, it, vi } from "vitest";
import {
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
});
