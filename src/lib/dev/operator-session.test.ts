import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createOperatorSessionValue,
  verifyOperatorSessionValue,
  OPERATOR_SESSION_MAX_AGE_SEC,
} from "./operator-session";

describe("operator session", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("binds a short-lived session to the Clerk subject without storing the operator token", () => {
    vi.stubEnv("OPERATOR_ACCESS_TOKEN", "test-operator-secret-value");
    const now = Date.parse("2026-09-06T12:00:00.000Z");
    const value = createOperatorSessionValue("user_clerk_op", now);
    expect(value).toBeTruthy();
    expect(value).not.toContain("test-operator-secret-value");
    expect(verifyOperatorSessionValue(value!, "user_clerk_op", now + 1_000)).toBe(
      true,
    );
    expect(verifyOperatorSessionValue(value!, "user_other", now + 1_000)).toBe(
      false,
    );
    expect(
      verifyOperatorSessionValue(
        value!,
        "user_clerk_op",
        now + (OPERATOR_SESSION_MAX_AGE_SEC + 1) * 1000,
      ),
    ).toBe(false);
  });

  it("rejects a tampered session value", () => {
    vi.stubEnv("OPERATOR_ACCESS_TOKEN", "test-operator-secret-value");
    const now = Date.parse("2026-09-06T12:00:00.000Z");
    const value = createOperatorSessionValue("user_clerk_op", now)!;
    const tampered = `${value.slice(0, -2)}ab`;
    expect(verifyOperatorSessionValue(tampered, "user_clerk_op", now)).toBe(
      false,
    );
  });

  it("does not create a session when the operator credential is missing", () => {
    vi.stubEnv("OPERATOR_ACCESS_TOKEN", "");
    expect(createOperatorSessionValue("user_clerk_op")).toBeNull();
  });
});
