import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const source = readFileSync(
  path.join(
    process.cwd(),
    "src/components/recruiting-board/RecruitingIntakeForm.tsx",
  ),
  "utf8",
);

describe("recruiting intake review summary", () => {
  it("shows the actor, film status, and primary goal before submission", () => {
    expect(source).toContain('label="Completed by"');
    expect(source).toContain('extras.actorRole === "parent"');
    expect(source).toContain('label="Film status"');
    expect(source).toContain("extras.filmStatus");
    expect(source).toContain('label="Primary goal"');
    expect(source).toContain("extras.primaryGoal.trim()");
  });

  it("keeps proof links and GPA visible alongside the film answer", () => {
    expect(source).toContain('label="Film link"');
    expect(source).toContain('label="Profile link"');
    expect(source).toContain('label="GPA"');
  });
});
