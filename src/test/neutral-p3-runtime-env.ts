import { vi } from "vitest";

/** Keep unit tests off the cloud P3 acceptance preview identity. */
export function stubNeutralP3RuntimeEnv(): void {
  vi.stubEnv("APP_ENV", "test");
  vi.stubEnv("SITE_URL", "");
  vi.stubEnv("VERCEL_GIT_COMMIT_REF", "");
  vi.stubEnv("VERCEL_BRANCH_URL", "");
  vi.stubEnv("P3_ACCEPTANCE_BRANCH", "");
  vi.stubEnv("AH_P3_SYNTHETIC_WRITE_GUARD", "");
  vi.stubEnv("P3_ALLOWED_CLERK_SUBJECTS", "");
}
