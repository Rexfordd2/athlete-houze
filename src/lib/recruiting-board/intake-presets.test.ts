import { describe, expect, it } from "vitest";
import {
  appendNotePhrase,
  isDesiredLevelPresetActive,
  NOTES_HELPER_CHIPS,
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

  it("uses position-neutral note prompts", () => {
    expect(NOTES_HELPER_CHIPS).toEqual([
      "My strongest football skills:",
      "My playing style:",
      "Verified stats or measurables:",
      "Leadership, awards, or accomplishments:",
      "What I am working to improve:",
      "Academic priorities:",
      "Travel or location preferences:",
      "What coaches should know about me:",
    ]);
  });

  it("appends note prompts on separate lines without duplicating", () => {
    const first = appendNotePhrase("", "My strongest football skills:");
    expect(first).toBe("My strongest football skills: ");

    const second = appendNotePhrase(first, "My strongest football skills:");
    expect(second).toBe(first);

    const third = appendNotePhrase(second, "My playing style:");
    expect(third).toBe("My strongest football skills:\nMy playing style: ");
  });

  it("does not duplicate prompts already present in free text", () => {
    const notes = "My playing style: I stay disciplined and communicate with teammates.";
    expect(appendNotePhrase(notes, "My playing style:")).toBe(notes);
  });
});
