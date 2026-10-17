import { describe, expect, it } from "vitest";
import { buildStaticHealthPayload } from "@/lib/athlete-houze/health";
import { containsSecretLeak } from "@/lib/deployment";
import {
  FULL_GIT_SHA_RE,
  normalizeReleaseSha,
  resolveReleaseSha,
  resolveReleaseShaFromEnv,
} from "@/lib/deployment/release-sha";
import { containsUnsafePii } from "@/lib/demo/types";

const SAMPLE_SHA = "33bb7bc351348590096c7070cffa5fd07ddf0c2b";

describe("release SHA normalization", () => {
  it("accepts a valid full Git SHA", () => {
    expect(normalizeReleaseSha(SAMPLE_SHA)).toBe(SAMPLE_SHA);
    expect(normalizeReleaseSha(SAMPLE_SHA.toUpperCase())).toBe(SAMPLE_SHA);
    expect(FULL_GIT_SHA_RE.test(SAMPLE_SHA)).toBe(true);
  });

  it("returns null for missing or malformed Git metadata", () => {
    expect(normalizeReleaseSha(null)).toBeNull();
    expect(normalizeReleaseSha(undefined)).toBeNull();
    expect(normalizeReleaseSha("")).toBeNull();
    expect(normalizeReleaseSha("not-a-sha")).toBeNull();
    expect(normalizeReleaseSha("33bb7bc")).toBeNull();
    expect(normalizeReleaseSha("g".repeat(40))).toBeNull();
  });

  it("never fabricates a SHA when env and baked marker are absent", () => {
    expect(
      resolveReleaseSha({
        env: {} as unknown as NodeJS.ProcessEnv,
        baked: null,
        allowGitHead: false,
      }),
    ).toBeNull();
  });

  it("prefers env over baked marker", () => {
    expect(
      resolveReleaseSha({
        env: { RELEASE_SHA: SAMPLE_SHA } as unknown as NodeJS.ProcessEnv,
        baked: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        allowGitHead: false,
      }),
    ).toBe(SAMPLE_SHA);
  });

  it("reads RELEASE_SHA / NEXT_PUBLIC_RELEASE_SHA from env", () => {
    expect(
      resolveReleaseShaFromEnv({
        NEXT_PUBLIC_RELEASE_SHA: SAMPLE_SHA,
      } as unknown as NodeJS.ProcessEnv),
    ).toBe(SAMPLE_SHA);
    expect(
      resolveReleaseShaFromEnv({
        RELEASE_SHA: "short",
      } as unknown as NodeJS.ProcessEnv),
    ).toBeNull();
  });

  it("reads VERCEL_GIT_COMMIT_SHA when explicit release env is absent", () => {
    expect(
      resolveReleaseShaFromEnv({
        VERCEL_GIT_COMMIT_SHA: SAMPLE_SHA,
      } as unknown as NodeJS.ProcessEnv),
    ).toBe(SAMPLE_SHA);
  });

  it("prefers RELEASE_SHA over VERCEL_GIT_COMMIT_SHA", () => {
    const override = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    expect(
      resolveReleaseShaFromEnv({
        RELEASE_SHA: override,
        VERCEL_GIT_COMMIT_SHA: SAMPLE_SHA,
      } as unknown as NodeJS.ProcessEnv),
    ).toBe(override);
  });
});

describe("healthz releaseSha field", () => {
  it("includes releaseSha in the public health shape", () => {
    const payload = buildStaticHealthPayload();
    expect(payload).toHaveProperty("releaseSha");
    expect(
      payload.releaseSha === null || FULL_GIT_SHA_RE.test(payload.releaseSha),
    ).toBe(true);
  });

  it("does not leak secrets or build-machine details via releaseSha payloads", () => {
    const payload = buildStaticHealthPayload();
    const withSha = {
      ...payload,
      releaseSha: SAMPLE_SHA,
    };
    const serialized = JSON.stringify(withSha);

    expect(containsSecretLeak(withSha)).toBe(false);
    expect(containsUnsafePii(withSha)).toBe(false);
    expect(serialized).not.toMatch(/CLERK_SECRET_KEY/i);
    expect(serialized).not.toMatch(/DATABASE_URL/i);
    expect(serialized).not.toMatch(/postgresql:\/\//i);
    expect(serialized).not.toMatch(/Users\\\\/i);
    expect(serialized).not.toMatch(/C:\\\\/i);
    expect(serialized).not.toMatch(/sk-[a-zA-Z0-9]{10,}/);
  });
});
