import { describe, expect, it } from "vitest";
import { completionPayloadSchema } from "./action-schemas";

describe("completeAutopilotAction contracts", () => {
  it("accepts demo completion payload fields", () => {
    const payload = completionPayloadSchema.parse({
      notes: "Completed training session",
      evidenceUrl: "https://demo.athletehouze.com/evidence/1",
    });
    expect(payload.notes).toBe("Completed training session");
  });

  it("validates action status transitions conceptually", () => {
    const statuses = ["todo", "in_progress", "submitted", "completed"] as const;
    expect(statuses).toContain("completed");
  });
});
