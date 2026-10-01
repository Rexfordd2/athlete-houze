import { describe, expect, it } from "vitest";
import {
  buildProofChecklist,
  isUnsafeProofGuidance,
  mapProofPriority,
  toProofChecklistItem,
} from "./proof-checklist";
import type { MissingProofItem } from "./types";

function makeProofItem(
  overrides: Partial<MissingProofItem> = {},
): MissingProofItem {
  return {
    athleteId: "web-athlete-1",
    proofItem: "Game or training film link",
    priority: "high",
    notes: "Coaches need film to evaluate fit",
    ...overrides,
  };
}

describe("proof checklist", () => {
  it("maps film gaps to athlete-friendly checklist copy", () => {
    const item = toProofChecklistItem(makeProofItem(), 0);
    expect(item).toMatchObject({
      whatIsMissing: "Public film link",
      whyItMatters: "Coaches need quick proof before they spend time.",
      howToFix: expect.stringContaining("Hudl"),
      priority: "High",
    });
    expect(item?.howToFix).not.toMatch(/transcript|parent|phone|address/i);
  });

  it("maps profile and GPA gaps with plain-English guidance", () => {
    const profile = toProofChecklistItem(
      makeProofItem({
        proofItem: "Athlete profile or resume link",
        priority: "medium",
      }),
      0,
    );
    const gpa = toProofChecklistItem(
      makeProofItem({
        proofItem: "GPA",
        priority: "low",
        notes: "",
      }),
      1,
    );

    expect(profile?.whatIsMissing).toBe("Public athlete profile");
    expect(profile?.howToFix).toMatch(/MaxPreps|SportsRecruits|NCSA/i);
    expect(gpa?.whatIsMissing).toBe("GPA (optional)");
    expect(gpa?.howToFix).toMatch(/comfortable sharing/i);
    expect(gpa?.howToFix).toMatch(/never ask for transcripts/i);
  });

  it("sorts checklist items by priority and dedupes proof gaps", () => {
    const checklist = buildProofChecklist([
      makeProofItem({
        proofItem: "Athlete profile or resume link",
        priority: "medium",
      }),
      makeProofItem({
        proofItem: "Game or training film link",
        priority: "high",
      }),
      makeProofItem({
        proofItem: "Game or training film link",
        priority: "high",
      }),
      makeProofItem({
        proofItem: "Graduation year",
        priority: "medium",
      }),
    ]);

    expect(checklist).toHaveLength(3);
    expect(checklist.map((entry) => entry.priority)).toEqual(["High", "Medium", "Medium"]);
    expect(checklist[0]?.whatIsMissing).toBe("Public film link");
  });

  it("drops proof gaps that request private data", () => {
    expect(
      isUnsafeProofGuidance("Upload your transcript and parent phone number"),
    ).toBe(true);

    const unsafe = toProofChecklistItem(
      makeProofItem({
        proofItem: "Parent contact info",
        notes: "Add parent phone and home address",
      }),
      0,
    );
    expect(unsafe).toBeNull();
  });

  it("maps csv priority labels to display priorities", () => {
    expect(mapProofPriority("high")).toBe("High");
    expect(mapProofPriority("medium")).toBe("Medium");
    expect(mapProofPriority("low")).toBe("Low");
    expect(mapProofPriority("")).toBe("Medium");
  });
});
