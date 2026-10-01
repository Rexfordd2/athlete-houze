import { describe, expect, it } from "vitest";
import {
  PROGRAM_RESOURCE_LABELS,
  buildDetailProgramLinks,
  buildSearchProgramLinks,
  toSafeStoredHref,
  verificationStateFromStatus,
} from "./program-links";

describe("program resource links", () => {
  it("accepts stored http(s) URLs and rejects unsafe schemes", () => {
    expect(toSafeStoredHref("https://example.edu/football")).toBe(
      "https://example.edu/football",
    );
    expect(toSafeStoredHref("http://example.edu")).toBe("http://example.edu/");
    expect(toSafeStoredHref("javascript:alert(1)")).toBeNull();
    expect(toSafeStoredHref("data:text/html,hi")).toBeNull();
    expect(toSafeStoredHref("/roster")).toBeNull();
    expect(toSafeStoredHref("example.edu/roster")).toBeNull();
    expect(toSafeStoredHref("")).toBeNull();
    expect(toSafeStoredHref(null)).toBeNull();
  });

  it("never guesses missing routes from a school host", () => {
    const links = buildSearchProgramLinks({
      officialWebsite: "https://example.edu",
      officialAthleticsUrl: null,
      sportPageUrl: null,
      rosterPageUrl: null,
      staffPageUrl: null,
      schedulePageUrl: null,
      recruitingQuestionnaireUrl: null,
      verificationStatus: "verified",
    });
    expect(links.map((row) => row.key)).toEqual(["school"]);
    expect(links.some((row) => row.href.includes("/roster"))).toBe(false);
    expect(links.some((row) => row.href.includes("/coaches"))).toBe(false);
  });

  it("omits missing URLs and keeps unverified stored URLs clickable", () => {
    const links = buildSearchProgramLinks({
      officialWebsite: "https://school.example.edu",
      officialAthleticsUrl: "https://athletics.example.edu",
      sportPageUrl: "https://athletics.example.edu/football",
      rosterPageUrl: "https://athletics.example.edu/football/roster",
      staffPageUrl: null,
      schedulePageUrl: "ftp://athletics.example.edu/schedule",
      recruitingQuestionnaireUrl: "https://athletics.example.edu/questionnaire",
      verificationStatus: "source_reported",
      lastVerifiedAt: null,
    });
    expect(links.map((row) => row.key)).toEqual([
      "school",
      "athletics",
      "football",
      "roster",
      "questionnaire",
    ]);
    expect(links.find((row) => row.key === "coaches")).toBeUndefined();
    expect(links.find((row) => row.key === "schedule")).toBeUndefined();
    expect(links.every((row) => row.verificationState === "unverified")).toBe(true);
    expect(links.find((row) => row.key === "roster")?.href).toBe(
      "https://athletics.example.edu/football/roster",
    );
  });

  it("preserves verification metadata separately from URL presence", () => {
    expect(verificationStateFromStatus("verified")).toBe("verified");
    expect(verificationStateFromStatus("stale")).toBe("needs_recheck");
    expect(verificationStateFromStatus("unverified")).toBe("unverified");
    const verified = buildDetailProgramLinks({
      officialWebsite: "https://example.edu",
      admissionsUrl: "https://example.edu/admissions",
      financialAidUrl: "https://example.edu/aid",
      academicProgramUrl: "https://example.edu/academics",
      officialAthleticsUrl: "https://athletics.example.edu",
      verificationStatus: "verified",
      lastVerifiedAt: "2026-08-01T00:00:00.000Z",
    });
    expect(verified.map((row) => row.key)).toEqual([
      "school",
      "athletics",
      "admissions",
      "financial_aid",
      "academic_program",
    ]);
    expect(verified.every((row) => row.verificationState === "verified")).toBe(true);
    expect(verified[0]?.lastVerifiedAt).toBe("2026-08-01T00:00:00.000Z");
    const stale = buildSearchProgramLinks({
      officialWebsite: "https://example.edu",
      verificationStatus: "stale",
      lastVerifiedAt: "2024-01-01T00:00:00.000Z",
    });
    expect(stale[0]?.verificationState).toBe("needs_recheck");
    expect(stale[0]?.lastVerifiedAt).toBe("2024-01-01T00:00:00.000Z");
  });

  it("uses directory labels for search cards", () => {
    expect(PROGRAM_RESOURCE_LABELS.school).toBe("School");
    expect(PROGRAM_RESOURCE_LABELS.athletics).toBe("Athletics");
    expect(PROGRAM_RESOURCE_LABELS.football).toBe("Football");
    expect(PROGRAM_RESOURCE_LABELS.roster).toBe("Roster");
    expect(PROGRAM_RESOURCE_LABELS.coaches).toBe("Coaches");
    expect(PROGRAM_RESOURCE_LABELS.schedule).toBe("Schedule");
    expect(PROGRAM_RESOURCE_LABELS.questionnaire).toBe("Questionnaire");
  });
});
