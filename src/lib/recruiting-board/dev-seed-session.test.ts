import { afterEach, describe, expect, it } from "vitest";
import {
  assertDevSeedPackageSafe,
  buildDevSeedWeeklyPackage,
  createDevSeedRecruitingBoardSession,
  DEV_DEMO_INTAKE,
  isDevDemoRecruitingSession,
} from "./dev-seed-session";
import { buildSessionResumeSummary, isSessionResumable } from "./session-resume";
import { buildCoachReviewPayload } from "./coach-review";
import { gatePackageForClient } from "./safety-gates";
import { loadSession } from "./session-store";

describe("dev seed recruiting board session", () => {
  afterEach(() => {
    // Sessions persist to .data during tests; each run uses a fresh UUID.
  });

  it("builds the required demo package counts and review mix", () => {
    const pkg = buildDevSeedWeeklyPackage();
    assertDevSeedPackageSafe(pkg);

    expect(pkg.best25Targets.length).toBe(25);
    expect(pkg.additional75Targets.length).toBe(75);
    expect(pkg.outreachDrafts.length).toBe(5);
    expect(pkg.missingProof.length).toBe(3);
    expect(pkg.pathwaySummary?.additional75Count).toBe(75);

    const verificationStatuses = new Set(pkg.best25Targets.map((target) => target.verificationStatus));
    expect(verificationStatuses.has("verified_current")).toBe(true);
    expect(verificationStatuses.has("fallback_only")).toBe(true);
    expect(verificationStatuses.has("manual_review")).toBe(true);
    expect(verificationStatuses.has("needs_recheck")).toBe(true);
  });

  it("creates a resumable completed dev demo session", async () => {
    const session = await createDevSeedRecruitingBoardSession();
    const saved = await loadSession(session.id);

    expect(saved).not.toBeNull();
    expect(saved?.status).toBe("completed");
    expect(saved?.isDevDemo).toBe(true);
    expect(isDevDemoRecruitingSession(saved!)).toBe(true);
    expect(isSessionResumable(saved!)).toBe(true);

    const resume = buildSessionResumeSummary(saved!);
    expect(resume.isDevDemo).toBe(true);
    expect(resume.canOpenPlan).toBe(true);
    expect(resume.position).toBe(DEV_DEMO_INTAKE.position);

    const clientPackage = gatePackageForClient(
      saved!.id,
      saved!.status,
      saved!.stage,
      saved!.package,
      saved!.verifications,
      saved!.error,
      saved!.weeklyTracker,
      saved!.targetStatuses,
      true,
    );
    expect(clientPackage.isDevDemo).toBe(true);

    const coachReview = buildCoachReviewPayload(saved!);
    expect(coachReview.outputCounts.best25).toBe(25);
    expect(coachReview.outputCounts.additional).toBe(75);
    expect(coachReview.outputCounts.drafts).toBe(5);
    expect(coachReview.outputCounts.missingProof).toBe(3);
    expect(coachReview.outputCounts.manualReview).toBe(4);
  });
});
