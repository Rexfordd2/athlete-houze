import { describe, expect, it } from "vitest";
import {
  appendNotePhrase,
  isDesiredLevelPresetActive,
  toggleDesiredLevelPreset,
} from "./intake-presets";

describe("intake presets", () => {
  it("toggles division I preset values", () => {
    const applied = toggleDesiredLevelPreset([], ["college_fbs", "college_fcs"]);
    expect(applied).toEqual(["college_fbs", "college_fcs"]);
    expect(isDesiredLevelPresetActive(applied, ["college_fbs", "college_fcs"])).toBe(true);

    const removed = toggleDesiredLevelPreset(applied, ["college_fbs", "college_fcs"]);
    expect(removed).toEqual([]);
  });

  it("merges preset values without removing unrelated selections", () => {
    const merged = toggleDesiredLevelPreset(["college_d3"], ["college_d2"]);
    expect(merged).toEqual(["college_d3", "college_d2"]);
  });

  it("appends note phrases without duplicating", () => {
    const first = appendNotePhrase("", "Route running fit");
    expect(first).toBe("Route running fit");

    const second = appendNotePhrase(first, "Route running fit");
    expect(second).toBe("Route running fit");

    const third = appendNotePhrase(second, "YAC role");
    expect(third).toBe("Route running fit, YAC role");
  });

  it("does not duplicate phrases already present in free text", () => {
    const notes = "I want a slot receiver fit with quick routes";
    expect(appendNotePhrase(notes, "Slot receiver fit")).toBe(notes);
  });
});
