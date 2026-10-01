import { afterEach, describe, expect, it, vi } from "vitest";
import {
  assertOutreachAllowed,
  assertSafeSourceUrl,
  computeTargetReviewFlags,
  gatePackageForClient,
  isBlockedOutreachUrl,
  mapCsvRowToDraft,
  mapCsvRowToTarget,
  normalizePublicSourceUrl,
  sanitizeDisplayText,
  sanitizeRecruitingJobLogLine,
} from "@/lib/recruiting-board/safety-gates";
import type { RecruitingTarget, UrlVerification } from "@/lib/recruiting-board/types";

const baseTargetRow = {
  athlete_id: "web-athlete-1",
  organization_id: "org-test",
  organization_name: "Test University",
  opportunity_level: "college",
  best_contact_path_type: "staff_directory",
  best_contact_url: "https://example.edu/football/staff",
  best_email: "coach@example.edu",
  verification_status: "verified_current",
  contact_priority: "primary",
  recheck_after: "2099-01-01T00:00:00Z",
  next_action: "Review page",
  warnings: "",
  missing_proof: "",
  target_tier: "best_25",
  target_rank: "1",
  pathway_type: "tackle",
  is_fallback: "false",
  why_this_target: "Good fit",
  expansion_tier: "nearby_fit",
  fit_reason: "Nearby",
  why_recommended: "Strong match",
  risk_warning: "",
};

describe("recruiting-board safety gates", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("blocks mailto, tel, and sms links", () => {
    expect(isBlockedOutreachUrl("mailto:coach@school.edu")).toBe(true);
    expect(isBlockedOutreachUrl("tel:5551234567")).toBe(true);
    expect(isBlockedOutreachUrl("sms:5551234567")).toBe(true);
    expect(isBlockedOutreachUrl("https://school.edu/coaches")).toBe(false);
  });

  it("normalizes scheme-less official websites without dropping them", () => {
    expect(normalizePublicSourceUrl("www.gatech.edu/")).toBe("https://www.gatech.edu/");
    expect(normalizePublicSourceUrl("https://example.edu/football")).toBe(
      "https://example.edu/football",
    );
    expect(normalizePublicSourceUrl("mailto:coach@example.edu")).toBe("");
  });

  it("rejects unsafe source URLs", () => {
    expect(() => assertSafeSourceUrl("mailto:test@example.com")).toThrow(
      /not allowed/i,
    );
    expect(() => assertSafeSourceUrl("")).toThrow(/required/i);
  });

  it("drops email fields when mapping CSV rows", () => {
    const target = mapCsvRowToTarget(baseTargetRow);
    expect(target).not.toBeNull();
    expect(JSON.stringify(target)).not.toContain("coach@example.edu");
    expect(target?.bestContactUrl).toBe("https://example.edu/football/staff");
  });

  it("flags fallback and stale targets", () => {
    const fallback = mapCsvRowToTarget({
      ...baseTargetRow,
      is_fallback: "true",
      verification_status: "fallback_only",
    });
    expect(fallback?.reviewFlags).toContain("fallback_only");

    const stale = mapCsvRowToTarget({
      ...baseTargetRow,
      verification_status: "needs_recheck",
      recheck_after: "2020-01-01T00:00:00Z",
    });
    expect(stale?.reviewFlags).toContain("stale");
  });

  it("redacts banned guarantee language", () => {
    const text = sanitizeDisplayText("We offer a guaranteed scholarship");
    expect(text).toContain("[unsafe claim removed]");
    expect(text).not.toMatch(/guaranteed scholarship/i);
  });

  it("requires URL verification before outreach", () => {
    const target = mapCsvRowToTarget(baseTargetRow)!;
    const verifications: UrlVerification[] = [];

    expect(() => assertOutreachAllowed(target, verifications)).toThrow(
      /confirm the source link/i,
    );

    assertOutreachAllowed(target, [
      {
        targetId: target.id,
        sourceUrl: target.bestContactUrl,
        verifiedAt: new Date().toISOString(),
      },
    ]);
  });

  it("tracks verification progress for client package", () => {
    const target = mapCsvRowToTarget(baseTargetRow)!;
    const pkg = {
      parsedAt: new Date().toISOString(),
      best25Targets: [target],
      additional75Targets: [],
      outreachDrafts: [],
      missingProof: [],
      pathwaySummary: null,
      targetExpansionReportMd: "# Target Expansion Report\n\npython run.py --build",
      readmeWeeklyUseMd:
        "Copy data/athletes/template.csv and run python run.py in tools/football-contact-engine",
    };

    const gated = gatePackageForClient("sess-1", "completed", "done", pkg, []);
    expect(gated.verificationProgress.total).toBe(1);
    expect(gated.verificationProgress.allVerified).toBe(false);
    expect(gated.weeklyTracker.days.day1.status).toBe("not_started");
    expect(gated.targetStatusProgress.total).toBe(1);
    expect(gated.package).not.toHaveProperty("readmeWeeklyUseMd");
    expect(gated.package).not.toHaveProperty("targetExpansionReportMd");
    expect(gated.diagnostics).toBeUndefined();
    expect(JSON.stringify(gated)).not.toMatch(/run\.py|football-contact-engine|\.csv/i);
  });

  it("includes package diagnostics only when explicitly enabled", () => {
    vi.stubEnv("ENABLE_RECRUITING_BOARD_INTERNAL_DIAGNOSTICS", "true");
    const target = mapCsvRowToTarget(baseTargetRow)!;
    const pkg = {
      parsedAt: new Date().toISOString(),
      best25Targets: [target],
      additional75Targets: [],
      outreachDrafts: [],
      missingProof: [],
      pathwaySummary: null,
      targetExpansionReportMd: "expansion report",
      readmeWeeklyUseMd: "operator readme",
    };

    const gated = gatePackageForClient("sess-1", "completed", "done", pkg, []);
    expect(gated.package).not.toHaveProperty("readmeWeeklyUseMd");
    expect(gated.package).not.toHaveProperty("targetExpansionReportMd");
    expect(gated.diagnostics?.readmeWeeklyUseMd).toBe("operator readme");
    expect(gated.diagnostics?.targetExpansionReportMd).toBe("expansion report");
  });

  it("drops mailto additional targets so delivered count can be below the soft cap of 75", () => {
    const mailto = mapCsvRowToTarget({
      ...baseTargetRow,
      organization_id: "nccaa",
      organization_name: "NCCAA Member Schools",
      best_contact_url: "mailto:contact@nccaa.org",
      target_tier: "additional_75",
      target_rank: "65",
      verification_status: "fallback_only",
      contact_priority: "fallback",
    });
    expect(mailto).toBeNull();

    const safe = mapCsvRowToTarget({
      ...baseTargetRow,
      target_tier: "additional_75",
      target_rank: "66",
    });
    expect(safe).not.toBeNull();
  });

  it("sanitizes engine job log lines before persistence", () => {
    expect(
      sanitizeRecruitingJobLogLine(
        "Athlete profile saved for engine (data/athletes/web_abc.csv).",
      ),
    ).not.toMatch(/\.csv|data\/athletes/i);
    expect(
      sanitizeRecruitingJobLogLine(
        "stderr: Contact lake backup: C:\\Users\\demo\\tools\\football-contact-engine\\outputs\\backups\\x.zip",
      ),
    ).toBe("Engine progress update.");
    expect(sanitizeRecruitingJobLogLine("Building your opportunity map")).toContain(
      "opportunity map",
    );
  });

  it("marks outreach drafts as draft-only", () => {
    const draft = mapCsvRowToDraft(
      {
        athlete_id: "web-athlete-1",
        organization_name: "Test U",
        draft_subject: "Hello",
        draft_body: "Draft body",
        follow_up_days: "7",
        warnings: "",
        draft_only: "true",
      },
      0,
    );
    expect(draft?.draftOnly).toBe(true);
  });
});
