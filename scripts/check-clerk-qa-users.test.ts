import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const script = resolve(process.cwd(), "scripts/check-clerk-qa-users.mjs");

function run(overrides: Record<string, string>) {
  const env = {
    ...process.env,
    AH_AUTHENTICATED_ACCEPTANCE: "required",
    E2E_USER_A_EMAIL: "qa-a@example.invalid",
    E2E_USER_B_EMAIL: "qa-a@example.invalid",
    E2E_USER_C_EMAIL: "qa-c@example.invalid",
    CLERK_SECRET_KEY: "sk_test_synthetic_not_a_secret",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_synthetic_not_a_key",
    PREVIEW_DATABASE_ASSERTION: "confirmed_non_production",
    ...overrides,
  };
  return spawnSync(process.execPath, [script], {
    cwd: process.cwd(),
    env,
    encoding: "utf8",
  });
}

describe("synthetic Clerk acceptance preflight", () => {
  it("rejects duplicate family identities before contacting Clerk", () => {
    const result = run({});
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("qa_emails_distinct_and_configured=false");
    expect(result.stdout).toContain("RESULT: NO-GO");
  });
  it("rejects live Clerk keys even when synthetic users are configured", () => {
    const result = run({
      E2E_USER_B_EMAIL: "qa-b@example.invalid",
      CLERK_SECRET_KEY: "sk_live_synthetic_bad_key",
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("qa_development_clerk_keys_configured=false");
  });
  it("requires explicit non-production target assertion", () => {
    const result = run({
      E2E_USER_B_EMAIL: "qa-b@example.invalid",
      PREVIEW_DATABASE_ASSERTION: "unknown",
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("qa_preview_assertion_configured=false");
  });
});
