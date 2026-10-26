/**
 * Component-facing contract tests for Message Studio UI helpers
 * (no React Testing Library in this repo).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { formatSaved } from "./SchoolQueue";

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

  it("formats a saved date in UTC so server and browser text match", () => {
    expect(formatSaved(null)).toBe("Not started");
    expect(formatSaved("not-a-date")).toBe("Saved");
    expect(formatSaved("2026-10-26T23:30:00.000Z")).toBe("Saved Oct 26");
    expect(read("SchoolQueue.tsx")).not.toMatch(/toLocaleDateString\(/);
  });

  it("composer is copy-only with save states", () => {
    const src = read("MessageComposer.tsx");
    expect(src).toMatch(/Copy final message/);
    expect(src).toMatch(/Saving|Saved|Save failed|Offline/i);
    expect(src).not.toMatch(/Send email|Auto-send|Connect Gmail/i);
  });

  it("shows an event-driven copy-only draft inbox", () => {
    const inbox = read("DraftTriggerInbox.tsx");
    expect(inbox).toMatch(/reason/);
    expect(inbox).toMatch(/Review/);
    expect(inbox).toMatch(/Edit draft/);
    expect(inbox).toMatch(/Copy/);
    expect(inbox).toMatch(/Dismiss/);
    expect(inbox).not.toMatch(/Send email|SMTP|mailto/i);
    expect(inbox).toMatch(/never sends recruiting messages/i);
    const studio = read("MessageStudio.tsx");
    expect(studio).toContain("DraftTriggerInbox");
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

  it("shows a loading state, not the starter buttons, while a school's saved message opens", () => {
    const src = read("MessageComposer.tsx");
    const loadingGuard = src.indexOf("detailLoading && selectedQueueItem.messageId && !messageIsForSchool");
    const starter = src.indexOf("Open starter message");
    expect(loadingGuard).toBeGreaterThan(-1);
    expect(loadingGuard).toBeLessThan(starter);
    expect(src).toMatch(/!message \|\| !draft \|\| !messageIsForSchool/);
  });
});
