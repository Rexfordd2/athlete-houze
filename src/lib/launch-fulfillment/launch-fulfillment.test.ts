import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildProofChecklist } from "@/lib/recruiting-board/proof-checklist";
import {
  COMPLIMENTARY_TEAM_ACCESS,
  resolveProofSprintCheckoutHref,
  resolveReviewSchedulingHref,
} from "@/lib/launch";
import {
  acceptComplimentaryCase,
  approveDeliverable,
  canOperatorAccept,
  computeClock,
  createInitialCaseState,
  DELIVERABLE_KEYS,
  deriveLifecycle,
  isManuallyChecked,
  markDelivered,
  requestReviewScheduling,
  setTaskCompletion,
} from "./lifecycle";
import { buildFourteenDayPlan } from "./plan";
import { buildParentSummaryModel } from "./parent-summary";

describe("proof sprint complimentary lifecycle", () => {
  it("does not start the 72-hour clock until intake, consent, and operator accept", () => {
    const base = createInitialCaseState({
      athleteId: "athlete-1",
      intakeCompletedAt: "2026-09-06T12:00:00.000Z",
      consentCompletedAt: "2026-09-06T12:05:00.000Z",
    });
    expect(deriveLifecycle(base)).toBe("awaiting_acceptance");
    expect(computeClock({ state: base }).dueAt).toBeNull();
    expect(canOperatorAccept(base)).toBe(true);

    const accepted = acceptComplimentaryCase(base, {
      acceptedAt: new Date("2026-09-06T13:00:00.000Z"),
    });
    expect(accepted.paymentRequired).toBe(false);
    expect(accepted.clockStartedAt).toBe("2026-09-06T13:00:00.000Z");
    expect(accepted.dueAt).toBe("2026-09-09T13:00:00.000Z");
    expect(deriveLifecycle(accepted)).toBe("in_review");
  });

  it("does not accept a case before intake and consent are complete", () => {
    const incomplete = createInitialCaseState({ athleteId: "athlete-1" });
    expect(deriveLifecycle(incomplete)).toBe("intake_incomplete");
    expect(canOperatorAccept(incomplete)).toBe(false);
    expect(
      acceptComplimentaryCase(incomplete, {
        acceptedAt: new Date("2026-09-06T13:00:00.000Z"),
      }),
    ).toBe(incomplete);
  });

  it("does not reset the 72-hour deadline on repeated acceptance", () => {
    const accepted = acceptComplimentaryCase(
      createInitialCaseState({
        athleteId: "athlete-1",
        intakeCompletedAt: "2026-09-06T12:00:00.000Z",
        consentCompletedAt: "2026-09-06T12:05:00.000Z",
      }),
      { acceptedAt: new Date("2026-09-06T13:00:00.000Z") },
    );
    const again = acceptComplimentaryCase(accepted, {
      acceptedAt: new Date("2026-09-10T13:00:00.000Z"),
    });
    expect(again).toBe(accepted);
    expect(again.dueAt).toBe("2026-09-09T13:00:00.000Z");
    expect(again.operatorAcceptedAt).toBe("2026-09-06T13:00:00.000Z");
  });

  it("does not use payment as the complimentary clock trigger", () => {
    expect(COMPLIMENTARY_TEAM_ACCESS.paymentRequired).toBe(false);
    expect(COMPLIMENTARY_TEAM_ACCESS.clockTrigger).toMatch(/operator accepts/i);
    expect(COMPLIMENTARY_TEAM_ACCESS.clockTrigger).not.toMatch(/payment/i);
    expect(resolveProofSprintCheckoutHref("")).toBeNull();
  });

  it("does not label FitMap manually checked until an operator approves it", () => {
    const state = createInitialCaseState({
      athleteId: "athlete-1",
      intakeCompletedAt: "2026-09-06T12:00:00.000Z",
      consentCompletedAt: "2026-09-06T12:05:00.000Z",
    });
    const accepted = acceptComplimentaryCase(state, {
      acceptedAt: new Date("2026-09-06T13:00:00.000Z"),
    });
    expect(isManuallyChecked(accepted.approvals.fitmap)).toBe(false);
    const summary = buildParentSummaryModel({
      athleteDisplayName: "Jordan",
      state: accepted,
      shortlistNotes: "Should stay draft.",
    });
    expect(summary.fitmapManuallyChecked).toBe(false);
    expect(summary.generatedDraftNotice).toMatch(/not a manually checked/i);

    const approved = approveDeliverable(accepted, "fitmap", { approvedBy: "op-1" });
    expect(isManuallyChecked(approved.approvals.fitmap)).toBe(true);
  });

  it("reaches ready only after every deliverable is approved, then delivered", () => {
    let state = acceptComplimentaryCase(
      createInitialCaseState({
        athleteId: "athlete-1",
        intakeCompletedAt: "2026-09-06T12:00:00.000Z",
        consentCompletedAt: "2026-09-06T12:05:00.000Z",
      }),
      { acceptedAt: new Date("2026-09-06T13:00:00.000Z") },
    );
    expect(markDelivered(state).deliveredAt).toBeNull();
    for (const key of DELIVERABLE_KEYS) {
      state = approveDeliverable(state, key, { approvedBy: "op-1" });
    }
    expect(deriveLifecycle(state)).toBe("ready");
    state = markDelivered(state, new Date("2026-09-08T13:00:00.000Z"));
    expect(deriveLifecycle(state)).toBe("delivered");
  });

  it("persists checklist completion and review-request without inventing a booking", () => {
    const withTask = setTaskCompletion(
      createInitialCaseState({ athleteId: "athlete-1" }),
      "proof-film",
      true,
    );
    expect(withTask.taskCompletion["proof-film"]).toBe(true);
    const requested = requestReviewScheduling(withTask);
    expect(requested.reviewScheduling.status).toBe("requested");
    expect(resolveReviewSchedulingHref(undefined)).toBeNull();
    expect(resolveReviewSchedulingHref("http://calendly.com/x")).toBeNull();
    expect(resolveReviewSchedulingHref("https://cal.example.com/review")).toBe(
      "https://cal.example.com/review",
    );
  });

  it("ties 14-day tasks to actual proof gaps", () => {
    const gaps = buildProofChecklist([
      { athleteId: "athlete-1", proofItem: "Public film link", priority: "high", notes: "" },
      { athleteId: "athlete-1", proofItem: "GPA", priority: "low", notes: "" },
    ]);
    const plan = buildFourteenDayPlan(gaps);
    expect(plan.some((task) => /film/i.test(task.title))).toBe(true);
    expect(plan.every((task) => task.day >= 1 && task.day <= 14)).toBe(true);
  });

  it("operator writes use signed-in operator auth, not demo mutations", () => {
    const actions = readFileSync(
      path.join(process.cwd(), "src/app/actions/proof-sprint-case-actions.ts"),
      "utf8",
    );
    expect(actions).toContain("requireAuthenticatedOperator");
    expect(actions).toContain("requireAthleteWriteAccess");
    expect(actions).not.toContain("assertDemoMutationAllowed");
    expect(actions).not.toContain("searchParams");
  });

  it("proof sprint queue requires operator credentials, not the feature flag gate", () => {
    const casesPage = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/proof-sprint-cases/page.tsx"),
      "utf8",
    );
    const unlockPage = readFileSync(
      path.join(
        process.cwd(),
        "src/app/dashboard/proof-sprint-cases/unlock/page.tsx",
      ),
      "utf8",
    );
    const auth = readFileSync(
      path.join(process.cwd(), "src/lib/auth/athlete-authorization.ts"),
      "utf8",
    );
    expect(casesPage).toContain("requireOperatorCredentialPage");
    expect(casesPage).not.toContain("requireOperatorUiPage");
    expect(casesPage).not.toContain("searchParams");
    expect(unlockPage).toContain("unlockOperatorSessionAction");
    expect(unlockPage).toContain('type="password"');
    expect(auth).toContain("assertOperatorCredentialPresented");
    expect(auth).toContain("hasValidOperatorSession");
    expect(auth).not.toContain("assertOperatorUiEnabled");
  });
});
