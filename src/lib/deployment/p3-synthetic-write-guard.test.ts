import { afterEach, describe, expect, it, vi } from "vitest";
import {
  P3_EXPECTED_SYNTHETIC_SUBJECT_COUNT,
  P3SyntheticWriteAccessDeniedError,
  assertP3SyntheticWriteSubjectAllowed,
  isP3AcceptancePreviewDeployment,
  parseP3SyntheticClerkSubjectAllowlist,
  p3SyntheticWriteIsolationActive,
} from "./p3-synthetic-write-guard";
import { P3_SOURCE_BRANCH } from "./p3-preview-isolation";

const APPROVED = [
  "user_2p3Synthetic001",
  "user_2p3Synthetic002",
  "user_2p3Synthetic003",
  "user_2p3Synthetic004",
  "user_2p3Synthetic005",
] as const;

function p3Env(
  overrides: Record<string, string | undefined> = {},
): Record<string, string | undefined> {
  return {
    APP_ENV: "preview",
    P3_ACCEPTANCE_BRANCH: P3_SOURCE_BRANCH,
    AH_P3_SYNTHETIC_WRITE_GUARD: "required",
    P3_ALLOWED_CLERK_SUBJECTS: APPROVED.join(","),
    ...overrides,
  };
}

describe("P3 synthetic write guard configuration", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("detects the P3 acceptance preview by branch and APP_ENV", () => {
    expect(
      isP3AcceptancePreviewDeployment({
        APP_ENV: "preview",
        VERCEL_GIT_COMMIT_REF: P3_SOURCE_BRANCH,
      }),
    ).toBe(true);
    expect(
      isP3AcceptancePreviewDeployment({
        APP_ENV: "preview",
        P3_ACCEPTANCE_BRANCH: P3_SOURCE_BRANCH,
      }),
    ).toBe(true);
    expect(
      isP3AcceptancePreviewDeployment({
        APP_ENV: "production",
        VERCEL_GIT_COMMIT_REF: P3_SOURCE_BRANCH,
      }),
    ).toBe(false);
    expect(
      isP3AcceptancePreviewDeployment({
        APP_ENV: "preview",
        VERCEL_GIT_COMMIT_REF: "main",
      }),
    ).toBe(false);
  });

  it("activates isolation only on the P3 preview with explicit guard flag", () => {
    expect(p3SyntheticWriteIsolationActive(p3Env())).toBe(true);
    expect(
      p3SyntheticWriteIsolationActive(
        p3Env({ AH_P3_SYNTHETIC_WRITE_GUARD: undefined }),
      ),
    ).toBe(false);
    expect(
      p3SyntheticWriteIsolationActive(
        p3Env({ VERCEL_GIT_COMMIT_REF: "main", P3_ACCEPTANCE_BRANCH: undefined }),
      ),
    ).toBe(false);
  });

  it("parses exactly five unique Clerk subjects", () => {
    const parsed = parseP3SyntheticClerkSubjectAllowlist(p3Env());
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.subjects.size).toBe(P3_EXPECTED_SYNTHETIC_SUBJECT_COUNT);
    for (const id of APPROVED) {
      expect(parsed.subjects.has(id)).toBe(true);
    }
  });

  it("fails closed on missing, malformed, or wrong-count allowlists", () => {
    expect(parseP3SyntheticClerkSubjectAllowlist(p3Env({ P3_ALLOWED_CLERK_SUBJECTS: "" })).ok).toBe(
      false,
    );
    expect(
      parseP3SyntheticClerkSubjectAllowlist(
        p3Env({ P3_ALLOWED_CLERK_SUBJECTS: APPROVED.slice(0, 4).join(",") }),
      ).ok,
    ).toBe(false);
    expect(
      parseP3SyntheticClerkSubjectAllowlist(
        p3Env({
          P3_ALLOWED_CLERK_SUBJECTS: `${APPROVED.join(",")},not-a-clerk-id`,
        }),
      ).ok,
    ).toBe(false);
    expect(
      parseP3SyntheticClerkSubjectAllowlist(
        p3Env({
          P3_ALLOWED_CLERK_SUBJECTS: `${APPROVED[0]},${APPROVED[0]},${APPROVED.slice(1).join(",")}`,
        }),
      ).ok,
    ).toBe(false);
  });
});

describe("P3 synthetic write subject enforcement", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows each approved Clerk subject without bypassing other rules", () => {
    for (const subject of APPROVED) {
      expect(() => assertP3SyntheticWriteSubjectAllowed(subject, p3Env())).not.toThrow();
    }
  });

  it("denies a sixth valid development subject", () => {
    expect(() =>
      assertP3SyntheticWriteSubjectAllowed("user_2p3Synthetic006", p3Env()),
    ).toThrow(P3SyntheticWriteAccessDeniedError);
  });

  it("denies all subjects when the allowlist is missing", () => {
    expect(() =>
      assertP3SyntheticWriteSubjectAllowed(APPROVED[0], p3Env({ P3_ALLOWED_CLERK_SUBJECTS: "" })),
    ).toThrow(P3SyntheticWriteAccessDeniedError);
  });

  it("does not enforce on production or non-P3 previews", () => {
    expect(() =>
      assertP3SyntheticWriteSubjectAllowed("user_2p3Synthetic006", {
        APP_ENV: "production",
        AH_P3_SYNTHETIC_WRITE_GUARD: "required",
        P3_ALLOWED_CLERK_SUBJECTS: APPROVED.join(","),
      }),
    ).not.toThrow();
    expect(() =>
      assertP3SyntheticWriteSubjectAllowed("user_2p3Synthetic006", {
        APP_ENV: "preview",
        VERCEL_GIT_COMMIT_REF: "main",
        AH_P3_SYNTHETIC_WRITE_GUARD: "required",
        P3_ALLOWED_CLERK_SUBJECTS: APPROVED.join(","),
      }),
    ).not.toThrow();
  });

  it("returns a generic denial message without configuration details", () => {
    try {
      assertP3SyntheticWriteSubjectAllowed("user_2p3Synthetic006", p3Env());
    } catch (err) {
      expect(err).toBeInstanceOf(P3SyntheticWriteAccessDeniedError);
      const message = (err as Error).message;
      expect(message).toBe("Access denied.");
      expect(message).not.toMatch(/user_/);
      expect(message).not.toMatch(/P3_/);
    }
  });
});
