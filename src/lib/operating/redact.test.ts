import { describe, expect, it } from "vitest";
import { redactErrorMessage, redactSecrets } from "./redact";

describe("operating redaction", () => {
  it("redacts nested secret keys and credential-like strings", () => {
    const input = {
      profile: {
        note: "safe",
        apiKey: "sk-test-secret-value-123456",
        api_key: "pk_live_abc123",
        nested: { password: "hunter2", ok: true },
      },
      authorization: "Bearer abc.def-token",
      hmac: "not-a-shaped-secret",
      cookie: "session",
      credential: { token: "keep-the-whole-object-hidden" },
      values: ["safe", "sk-test-another-secret-1234", "pk_test_publiclooking"],
    };

    const redacted = redactSecrets(input);
    const serialized = JSON.stringify(redacted);

    expect(redacted.profile.note).toBe("safe");
    expect(redacted.profile.apiKey).toBe("[redacted]");
    expect(redacted.profile.api_key).toBe("[redacted]");
    expect(redacted.profile.nested).toEqual({ password: "[redacted]", ok: true });
    expect(redacted.authorization).toBe("[redacted]");
    expect(redacted.hmac).toBe("[redacted]");
    expect(redacted.cookie).toBe("[redacted]");
    expect(redacted.credential).toBe("[redacted]");
    expect(redacted.values).toEqual(["safe", "[redacted]", "[redacted]"]);
    expect(serialized).not.toContain("sk-test-secret-value-123456");
    expect(serialized).not.toContain("sk-test-another-secret-1234");
    expect(serialized).not.toContain("pk_live_abc123");
    expect(serialized).not.toContain("pk_test_publiclooking");
    expect(serialized).not.toContain("Bearer abc.def-token");
    expect(serialized).not.toContain("hunter2");
  });

  it("redacts credential text inside error messages", () => {
    const message = redactErrorMessage(
      new Error("rejected sk-live-abcdefghijklmnopqrstuvwxyz and Bearer raw.token"),
    );
    expect(message).not.toContain("sk-live-");
    expect(message).not.toContain("Bearer raw.token");
    expect(message).toContain("[redacted]");
  });
});
