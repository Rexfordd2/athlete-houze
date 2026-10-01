import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { completionPayloadSchema } from "./action-schemas";

describe("completeAutopilotAction contracts", () => {
  it("accepts athlete-reported completion fields without inventing evidence", () => {
    const payload = completionPayloadSchema.parse({
      notes: "Completed training session",
      evidenceUrl: "https://demo.athletehouze.com/evidence/1",
      durationMinutes: 30,
      evidenceKind: "self_reported",
    });
    expect(payload.notes).toBe("Completed training session");
    expect(payload.durationMinutes).toBe(30);
  });

  it("rejects a non-URL evidence field rather than substituting a placeholder", () => {
    const parsed = completionPayloadSchema.safeParse({
      evidenceUrl: "not-a-url",
    });
    expect(parsed.success).toBe(false);
  });

  it("does not invent duration, placeholder evidence, or sent outreach", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/autopilot/complete-action.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/durationMinutes:\s*45/);
    expect(source).not.toContain("https://demo.athletehouze.com/content/placeholder");
    expect(source).toContain("ACTION_KEYS.fitmap");
    expect(source).toContain('status: "draft"');
    expect(source).toContain("sentAt: null");
    expect(source).toContain("existingDomainId");
    expect(source).toContain("Claim the row first");
    expect(source).not.toContain('status: "sent"');
  });
});
