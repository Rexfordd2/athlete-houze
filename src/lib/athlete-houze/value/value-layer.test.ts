import { describe, expect, it } from "vitest";
import {
  BANNED_CLAIMS,
  containsBannedClaim,
} from "@/lib/athlete-houze/safety";
import {
  computeAthletePassportReadiness,
  computeProofAssetGaps,
  computeRecruitingReadiness,
  createCoachOutreachDraft,
  createRecruiterTargetBoard,
  createSevenDayAutopilotPlan,
} from "@/lib/athlete-houze/value/compute-athlete-readiness";
import {
  coachOutreachDraftText,
  focusGroupTemplateText,
  parentCoachSummaryText,
  proofChecklistText,
  sevenDayPlanText,
  targetBoardStarterText,
} from "@/lib/athlete-houze/value/copyable-outputs";
import {
  EMPTY_DEMO_ATHLETE_INPUT,
  SAMPLE_DEMO_ATHLETE_INPUT,
} from "@/lib/athlete-houze/value/demo-athlete-input";
import { FEATURE_READINESS, READINESS_LABELS } from "@/lib/athlete-houze/readiness-labels";
import {
  RECRUITER_MAP_COPY,
  filterContactLakePreview,
  filterOpportunityPreview,
} from "@/lib/athlete-houze/football-opportunity-graph";
import { readFileSync } from "node:fs";
import path from "node:path";

describe("RC-3 value layer · readiness labels", () => {
  it("defines four readiness label types", () => {
    expect(Object.keys(READINESS_LABELS)).toEqual([
      "usable-now",
      "guided-demo",
      "mock-data",
      "future-state",
    ]);
  });

  it("marks usable flows as usable-now", () => {
    expect(FEATURE_READINESS["passport-builder"]).toBe("usable-now");
    expect(FEATURE_READINESS["coach-outreach-draft"]).toBe("usable-now");
    expect(FEATURE_READINESS["live-coach-contacts"]).toBe("future-state");
  });
});

describe("RC-3 value layer · compute functions", () => {
  it("returns scores and explanations for readiness checks", () => {
    const passport = computeAthletePassportReadiness(SAMPLE_DEMO_ATHLETE_INPUT);
    expect(passport.score).toBeGreaterThan(0);
    expect(passport.categories.length).toBeGreaterThan(0);
    expect(passport.categories[0]?.reason.length).toBeGreaterThan(0);

    const recruiting = computeRecruitingReadiness(SAMPLE_DEMO_ATHLETE_INPUT);
    expect(recruiting.label).toBe("Recruiting-readiness check");
    expect(recruiting.categories.some((c) => c.label === "Film status")).toBe(true);
  });

  it("missing fields produce gaps, not fake completion", () => {
    const empty = computeAthletePassportReadiness(EMPTY_DEMO_ATHLETE_INPUT);
    expect(empty.gaps.length).toBeGreaterThan(0);
    expect(empty.score).toBeLessThan(computeAthletePassportReadiness(SAMPLE_DEMO_ATHLETE_INPUT).score);

    const gaps = computeProofAssetGaps(EMPTY_DEMO_ATHLETE_INPUT);
    const missing = gaps.filter((g) => !g.present);
    expect(missing.length).toBeGreaterThan(3);
    expect(missing.some((g) => g.label === "Highlight film")).toBe(true);
  });

  it("generates seven-day plan without API calls", () => {
    const plan = createSevenDayAutopilotPlan(SAMPLE_DEMO_ATHLETE_INPUT);
    expect(plan).toHaveLength(7);
    expect(plan[0]?.action.length).toBeGreaterThan(0);
    const text = sevenDayPlanText(SAMPLE_DEMO_ATHLETE_INPUT);
    expect(text).toContain("Day 1");
    expect(text).not.toMatch(/fetch\(|api\//i);
  });

  it("outreach draft is marked draft-only", () => {
    const draft = createCoachOutreachDraft(SAMPLE_DEMO_ATHLETE_INPUT);
    expect(draft.disclaimer.toLowerCase()).toContain("draft");
    expect(draft.disclaimer.toLowerCase()).toContain("human");

    const text = coachOutreachDraftText(SAMPLE_DEMO_ATHLETE_INPUT);
    expect(text).toContain("DRAFT-ONLY");
    expect(text).toContain("Human-reviewed");
  });

  it("outreach draft does not claim guaranteed outcomes", () => {
    const text = coachOutreachDraftText(SAMPLE_DEMO_ATHLETE_INPUT);
    for (const phrase of BANNED_CLAIMS) {
      expect(text.toLowerCase()).not.toContain(phrase);
    }
    expect(text.toLowerCase()).toContain("no recruiting or offer promises");
  });
});

describe("RC-3 value layer · copyable outputs safety", () => {
  const outputs = [
    parentCoachSummaryText(SAMPLE_DEMO_ATHLETE_INPUT),
    sevenDayPlanText(SAMPLE_DEMO_ATHLETE_INPUT),
    proofChecklistText(SAMPLE_DEMO_ATHLETE_INPUT),
    coachOutreachDraftText(SAMPLE_DEMO_ATHLETE_INPUT),
    targetBoardStarterText(SAMPLE_DEMO_ATHLETE_INPUT),
    focusGroupTemplateText(),
  ];

  it("copyable outputs contain no secrets or PII patterns", () => {
    const joined = outputs.join("\n");
    expect(joined).not.toMatch(/postgresql:\/\//i);
    expect(joined).not.toMatch(/\bsk-[a-zA-Z0-9]{10,}\b/);
    expect(joined).not.toMatch(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    expect(joined).not.toMatch(/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/);
  });

  it("public copy contains no banned claims", () => {
    const joined = outputs.join(" ");
    expect(containsBannedClaim(joined)).toBe(false);
  });
});

describe("RC-3 value layer · recruiter map demo data", () => {
  it("uses fictional/demo schools only", () => {
    const board = createRecruiterTargetBoard(SAMPLE_DEMO_ATHLETE_INPUT);
    const allSchools = board.tiers.flatMap((t) => t.schools);
    expect(allSchools.length).toBeGreaterThan(0);
    for (const school of allSchools) {
      expect(school.division.toLowerCase()).toMatch(/fictional|fbs|fcs|dii|naia|juco/i);
      expect(school.name).not.toMatch(/@/);
    }

    const text = targetBoardStarterText(SAMPLE_DEMO_ATHLETE_INPUT);
    expect(text.toLowerCase()).toContain("fictional");
    expect(text.toLowerCase()).toContain("draft-only");
  });
});

describe("RC-6 · Contact Lake vs Athlete Ready", () => {
  it("explains Contact Lake vs Athlete Ready Contacts", () => {
    expect(RECRUITER_MAP_COPY.contactLakeNote.toLowerCase()).toContain("collect");
    expect(RECRUITER_MAP_COPY.athleteReadyNote.toLowerCase()).toContain("verified");
    expect(RECRUITER_MAP_COPY.fallbackNote.toLowerCase()).toContain("fallback");
  });

  it("Contact Lake preview includes fallback and manual review rows", () => {
    const lake = filterContactLakePreview("all");
    expect(lake.some((r) => r.verificationStatus === "fallback_only")).toBe(true);
    expect(lake.length).toBeGreaterThan(filterOpportunityPreview("all").length - 1);
  });

  it("Athlete Ready preview does not recommend stale contacts", () => {
    const rows = filterOpportunityPreview("all");
    expect(rows.every((r) => r.verificationStatus !== "stale")).toBe(true);
    expect(rows.every((r) => r.verificationStatus !== "do_not_use")).toBe(true);
  });

  it("Recruiter Map UI has no outbound send action", () => {
    const uiPath = path.join(
      process.cwd(),
      "src/components/athlete-houze/value/RecruiterMapValueExperience.tsx",
    );
    const source = readFileSync(uiPath, "utf8");
    expect(source.toLowerCase()).not.toMatch(/send email|mailto:|smtplib/);
    expect(source).toContain("Complete Contact Lake preview");
    expect(source).toContain("Athlete Ready Contacts preview");
    expect(source).toContain("RECRUITER_MAP_COPY");
  });

  it("Demand CRM remains absent from customer MVP nav", () => {
    const systemNavPath = path.join(process.cwd(), "src/components/athlete-houze/SystemNav.tsx");
    const athleteNavPath = path.join(
      process.cwd(),
      "src/components/athlete-houze/AthleteProductNav.tsx",
    );
    const systemSource = readFileSync(systemNavPath, "utf8");
    const athleteSource = readFileSync(athleteNavPath, "utf8");
    expect(systemSource).not.toContain("/dashboard/demand-crm");
    expect(athleteSource).not.toContain("/dashboard/demand-crm");
    expect(athleteSource).not.toContain("/founder/demand-crm");
  });
});

describe("RC-3 value layer · demand CRM labels", () => {
  it("focus group template uses not-yet-proven framing", () => {
    const text = focusGroupTemplateText();
    expect(text.toLowerCase()).toContain("not yet proven");
    expect(text.toLowerCase()).toContain("no pii");
  });
});
