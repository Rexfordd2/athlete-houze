import { afterEach, describe, expect, it, vi } from "vitest";
import {
  P3_ACCEPTANCE_SITE_HOST_MARKER,
  P3_EXPECTED_SYNTHETIC_SUBJECT_COUNT,
  P3SyntheticWriteAccessDeniedError,
  assertP3SyntheticWriteSubjectAllowed,
  isP3AcceptancePreviewDeployment,
  parseP3SyntheticClerkSubjectAllowlist,
  p3SyntheticWriteConfigurationReady,
  p3SyntheticWriteGuardFlagReady,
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

const P3_SITE_URL =
  "https://athlete-houze-git-cursor-p3-authenticated-e599af-athleteledger.vercel.app";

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
        APP_ENV: "preview",
        VERCEL_GIT_COMMIT_REF: "main",
      }),
    ).toBe(false);
  });

  it("stays on when APP_ENV is missing or wrong on the P3 branch", () => {
    expect(isP3AcceptancePreviewDeployment({ VERCEL_GIT_COMMIT_REF: P3_SOURCE_BRANCH })).toBe(true);
    expect(
      isP3AcceptancePreviewDeployment({
        APP_ENV: "production",
        VERCEL_GIT_COMMIT_REF: P3_SOURCE_BRANCH,
      }),
    ).toBe(true);
  });

  it("stays on when the branch ref conflicts with a P3 SITE_URL", () => {
    expect(
      isP3AcceptancePreviewDeployment({
        APP_ENV: "preview",
        VERCEL_GIT_COMMIT_REF: "some-other-branch",
        SITE_URL: P3_SITE_URL,
      }),
    ).toBe(true);
  });

  it("recognizes a P3 SITE_URL with a path, trailing slash, or no scheme", () => {
    const host = new URL(P3_SITE_URL).hostname;
    for (const siteUrl of [`${P3_SITE_URL}/`, `${P3_SITE_URL}/dashboard`, host, `http://${host}`]) {
      expect(isP3AcceptancePreviewDeployment({ SITE_URL: siteUrl }), siteUrl).toBe(true);
    }
  });

  it("recognizes the P3 branch URL when SITE_URL and branch ref are absent", () => {
    expect(
      isP3AcceptancePreviewDeployment({ VERCEL_BRANCH_URL: new URL(P3_SITE_URL).hostname }),
    ).toBe(true);
  });

  it("does not recognize production, other previews, or an unrelated vercel.app host", () => {
    for (const env of [
      { APP_ENV: "production", SITE_URL: "https://athletehouze.com", VERCEL_GIT_COMMIT_REF: "main" },
      {
        APP_ENV: "preview",
        SITE_URL: "https://athlete-houze-git-cursor-l1-s-synthetic-is-abc123-athleteledger.vercel.app",
        VERCEL_GIT_COMMIT_REF: "cursor/l1-s-synthetic-isolation-0525",
      },
      { SITE_URL: "https://cursor-p3-authenticated.example.com" },
      { SITE_URL: "not a url at all" },
      {},
    ]) {
      expect(isP3AcceptancePreviewDeployment(env), JSON.stringify(env)).toBe(false);
    }
  });

  it("identifies P3 via SITE_URL when branch metadata is absent", () => {
    expect(
      isP3AcceptancePreviewDeployment({
        APP_ENV: "preview",
        SITE_URL: P3_SITE_URL,
      }),
    ).toBe(true);
    expect(P3_SITE_URL).toContain(P3_ACCEPTANCE_SITE_HOST_MARKER);
    expect(
      isP3AcceptancePreviewDeployment({
        APP_ENV: "preview",
        SITE_URL: "https://athlete-houze-git-main-athleteledger.vercel.app",
      }),
    ).toBe(false);
    expect(
      isP3AcceptancePreviewDeployment({
        APP_ENV: "preview",
        SITE_URL: undefined,
        VERCEL_GIT_COMMIT_REF: undefined,
      }),
    ).toBe(false);
  });

  it("activates isolation on P3 preview regardless of guard flag presence", () => {
    expect(p3SyntheticWriteIsolationActive(p3Env())).toBe(true);
    expect(
      p3SyntheticWriteIsolationActive(p3Env({ AH_P3_SYNTHETIC_WRITE_GUARD: undefined })),
    ).toBe(true);
    expect(
      p3SyntheticWriteIsolationActive(
        p3Env({ VERCEL_GIT_COMMIT_REF: "main", P3_ACCEPTANCE_BRANCH: undefined }),
      ),
    ).toBe(false);
  });

  it("requires guard flag and valid allowlist for configuration-ready", () => {
    expect(p3SyntheticWriteConfigurationReady(p3Env())).toBe(true);
    expect(p3SyntheticWriteGuardFlagReady(p3Env())).toBe(true);
    expect(p3SyntheticWriteConfigurationReady(p3Env({ AH_P3_SYNTHETIC_WRITE_GUARD: "" }))).toBe(
      false,
    );
    expect(
      p3SyntheticWriteConfigurationReady(p3Env({ P3_ALLOWED_CLERK_SUBJECTS: "" })),
    ).toBe(false);
    expect(
      p3SyntheticWriteConfigurationReady({
        APP_ENV: "production",
        AH_P3_SYNTHETIC_WRITE_GUARD: "required",
      }),
    ).toBe(true);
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
  });
});

describe("P3 synthetic write subject enforcement", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows each approved Clerk subject when configuration is complete", () => {
    for (const subject of APPROVED) {
      expect(() => assertP3SyntheticWriteSubjectAllowed(subject, p3Env())).not.toThrow();
    }
  });

  it("denies a sixth valid development subject", () => {
    expect(() =>
      assertP3SyntheticWriteSubjectAllowed("user_2p3Synthetic006", p3Env()),
    ).toThrow(P3SyntheticWriteAccessDeniedError);
  });

  it("denies all subjects when the guard flag is missing on P3 preview", () => {
    expect(() =>
      assertP3SyntheticWriteSubjectAllowed(
        APPROVED[0],
        p3Env({ AH_P3_SYNTHETIC_WRITE_GUARD: undefined }),
      ),
    ).toThrow(P3SyntheticWriteAccessDeniedError);
  });

  it("denies all subjects when the allowlist is missing or malformed", () => {
    expect(() =>
      assertP3SyntheticWriteSubjectAllowed(APPROVED[0], p3Env({ P3_ALLOWED_CLERK_SUBJECTS: "" })),
    ).toThrow(P3SyntheticWriteAccessDeniedError);
    expect(() =>
      assertP3SyntheticWriteSubjectAllowed(
        APPROVED[0],
        p3Env({ P3_ALLOWED_CLERK_SUBJECTS: APPROVED.slice(0, 3).join(",") }),
      ),
    ).toThrow(P3SyntheticWriteAccessDeniedError);
  });

  it("denies via SITE_URL-identified P3 when guard is missing", () => {
    expect(() =>
      assertP3SyntheticWriteSubjectAllowed(APPROVED[0], {
        APP_ENV: "preview",
        SITE_URL: P3_SITE_URL,
        P3_ALLOWED_CLERK_SUBJECTS: APPROVED.join(","),
      }),
    ).toThrow(P3SyntheticWriteAccessDeniedError);
  });

  it("does not enforce on production or unrelated Preview branches", () => {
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
        SITE_URL: "https://athlete-houze-git-main-athleteledger.vercel.app",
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
