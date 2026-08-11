/**
 * Component-facing contract tests for Message Studio UI helpers
 * (no React Testing Library in this repo).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.join(process.cwd(), "src/components/recruiting-board/message-studio");

function read(name: string): string {
  return readFileSync(path.join(root, name), "utf8");
}

describe("Message Studio UI contracts", () => {
  it("MessageStudio uses desktop regions and mobile stepped flow", () => {
    const src = read("MessageStudio.tsx");
    expect(src).toMatch(/SchoolQueue/);
    expect(src).toMatch(/MessageComposer/);
    expect(src).toMatch(/MessageCoachPanel/);
    expect(src).toMatch(/mobile|step|lg:grid|md:grid/i);
    expect(src).not.toMatch(/\bLLM\b/);
    expect(src).not.toMatch(/gpt-4/i);
  });

  it("composer is copy-only with save states", () => {
    const src = read("MessageComposer.tsx");
    expect(src).toMatch(/Copy final message/);
    expect(src).toMatch(/Saving|Saved|Save failed|Offline/i);
    expect(src).not.toMatch(/Send email|Auto-send|Connect Gmail/i);
  });

  it("AI coach requires acceptance compare view", () => {
    const coach = read("MessageCoachPanel.tsx");
    const compare = read("AiSuggestionCompare.tsx");
    expect(coach).toMatch(/AI Message Coach/);
    expect(coach).toMatch(/Why this school may fit you/);
    expect(coach).toMatch(/Recruiter Quick View/);
    expect(coach).toMatch(/Facts used in this message/);
    expect(compare).toMatch(/Accept suggestion|Keep my version|Try again/i);
  });

  it("hook autosaves and handles conflict", () => {
    const src = read("useMessageStudio.ts");
    expect(src).toMatch(/AUTOSAVE_MS|800/);
    expect(src).toMatch(/VERSION_CONFLICT|conflict/);
    expect(src).toMatch(/AI_UNAVAILABLE_PUBLIC/);
  });
});
