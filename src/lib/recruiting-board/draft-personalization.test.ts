import { describe, expect, it } from "vitest";
import {
  canCopyPersonalizedDraft,
  createEmptyPersonalizationChecks,
  formatDraftForEditing,
  isPersonalizationChecklistComplete,
  validateEditedDraftForCopy,
} from "./draft-personalization";

const SAFE_DRAFT =
  "Subject: Intro\n\nCoach Smith,\n\nI am interested in your program because the culture fits my goals.";

function completeChecks() {
  return {
    verified_source: true,
    coach_name: true,
    fit_sentence: true,
    film_link: true,
    no_guarantees: true,
  };
}

describe("draft personalization", () => {
  it("formats drafts for manual editing", () => {
    expect(formatDraftForEditing("Hello", "Body text")).toBe("Subject: Hello\n\nBody text");
  });

  it("requires every personalization checklist item before copy", () => {
    const checks = createEmptyPersonalizationChecks();
    expect(isPersonalizationChecklistComplete(checks)).toBe(false);

    checks.verified_source = true;
    checks.coach_name = true;
    checks.fit_sentence = true;
    checks.film_link = true;
    expect(isPersonalizationChecklistComplete(checks)).toBe(false);

    checks.no_guarantees = true;
    expect(isPersonalizationChecklistComplete(checks)).toBe(true);
  });

  it("blocks copy when outreach is locked or checklist is incomplete", () => {
    expect(
      canCopyPersonalizedDraft({
        outreachUnlocked: false,
        checks: completeChecks(),
        editedText: SAFE_DRAFT,
      }),
    ).toBe(false);

    expect(
      canCopyPersonalizedDraft({
        outreachUnlocked: true,
        checks: createEmptyPersonalizationChecks(),
        editedText: SAFE_DRAFT,
      }),
    ).toBe(false);
  });

  it("blocks banned guarantee language in edited drafts", () => {
    const unsafeDraft = `${SAFE_DRAFT}\n\nWe offer a guaranteed scholarship.`;
    const result = validateEditedDraftForCopy(unsafeDraft);

    expect(result.ok).toBe(false);
    expect(result.bannedClaims.length).toBeGreaterThan(0);
    expect(result.issues.join(" ")).toMatch(/guarantee/i);

    expect(
      canCopyPersonalizedDraft({
        outreachUnlocked: true,
        checks: completeChecks(),
        editedText: unsafeDraft,
      }),
    ).toBe(false);
  });

  it("blocks private contact info and outreach automation links", () => {
    const withEmail = `${SAFE_DRAFT}\n\nReach me at athlete@example.com`;
    const withPhone = `${SAFE_DRAFT}\n\nCall me at 555-123-4567`;
    const withMailto = `${SAFE_DRAFT}\n\nmailto:coach@school.edu`;

    expect(validateEditedDraftForCopy(withEmail).ok).toBe(false);
    expect(validateEditedDraftForCopy(withPhone).ok).toBe(false);
    expect(validateEditedDraftForCopy(withMailto).ok).toBe(false);
  });

  it("allows copy when verification is unlocked, checklist is complete, and draft is safe", () => {
    expect(
      canCopyPersonalizedDraft({
        outreachUnlocked: true,
        checks: completeChecks(),
        editedText: SAFE_DRAFT,
      }),
    ).toBe(true);
  });
});
