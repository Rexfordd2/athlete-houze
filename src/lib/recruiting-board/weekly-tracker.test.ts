import { describe, expect, it } from "vitest";
import { gatePackageForClient } from "./safety-gates";
import {
  countCompletedTrackerDays,
  createDefaultWeeklyTracker,
  normalizeWeeklyTracker,
  patchWeeklyTracker,
  sanitizeTrackerNotes,
  WEEKLY_TRACKER_PLAN,
} from "./weekly-tracker";

describe("weekly recruiting tracker", () => {
  it("creates a default tracker with all weekly days", () => {
    const tracker = createDefaultWeeklyTracker();
    expect(WEEKLY_TRACKER_PLAN).toHaveLength(5);
    for (const day of WEEKLY_TRACKER_PLAN) {
      expect(tracker.days[day.id]).toEqual({ status: "not_started", notes: "" });
    }
  });

  it("normalizes older sessions missing tracker data", () => {
    const normalized = normalizeWeeklyTracker(null);
    expect(normalized.days.day1.status).toBe("not_started");
    expect(normalized.days.day7.notes).toBe("");
  });

  it("patches day status and notes while sanitizing unsafe language", () => {
    const updated = patchWeeklyTracker(createDefaultWeeklyTracker(), "day3", {
      status: "in_progress",
      notes: "Contacted Coach Smith. We offer a guaranteed scholarship.",
    });

    expect(updated.days.day3.status).toBe("in_progress");
    expect(updated.days.day3.notes).toContain("[unsafe claim removed]");
    expect(updated.days.day3.notes).not.toMatch(/guaranteed scholarship/i);
  });

  it("counts completed tracker days", () => {
    let tracker = createDefaultWeeklyTracker();
    tracker = patchWeeklyTracker(tracker, "day1", { status: "done" });
    tracker = patchWeeklyTracker(tracker, "day2", { status: "done" });
    expect(countCompletedTrackerDays(tracker)).toBe(2);
  });

  it("limits tracker notes length", () => {
    const longNotes = "a".repeat(600);
    expect(sanitizeTrackerNotes(longNotes)).toHaveLength(500);
  });

  it("includes tracker data in client package responses", () => {
    const tracker = patchWeeklyTracker(createDefaultWeeklyTracker(), "day1", {
      status: "done",
      notes: "Verified top 5 URLs",
    });

    const gated = gatePackageForClient("sess-1", "completed", "done", null, [], undefined, tracker);
    expect(gated.weeklyTracker.days.day1.status).toBe("done");
    expect(gated.weeklyTracker.days.day1.notes).toBe("Verified top 5 URLs");
  });
});
