import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildProofChecklist } from "@/lib/recruiting-board/proof-checklist";
import {
  COMPLIMENTARY_TEAM_ACCESS,
  resolveProofSprintCheckoutHref,
  resolveReviewSchedulingHref,
} from "@/lib/launch";
import { evidenceRefusal, sourcesForDeliverable, type EvidenceDraft } from "./evidence";
import {
  acceptComplimentaryCase,
  acknowledgeDelivery,
  approveDeliverable,
  canOperatorAccept,
  computeClock,
  confirmEligibility,
  createInitialCaseState,
  DELIVERABLE_KEYS,
  deriveLifecycle,
  deriveServiceStatus,
  isManuallyChecked,
  markDelivered,
  normalizeCaseState,
  recordReviewCompleted,
  recordReviewScheduled,
  requestReviewScheduling,
  setTaskCompletion,
  type DeliverableKey,
  type ProofSprintCaseState,
} from "./lifecycle";
import { buildFourteenDayPlan } from "./plan";
import { buildParentSummaryModel } from "./parent-summary";

function evidenceFor(key: DeliverableKey, statement?: string): EvidenceDraft {
  return {
    sourceLabel: sourcesForDeliverable(key)[0],
    observedAt: "2026-09-07",
    statement:
      statement ??
      (key === "fitmap"
        ? "Saved FitMap rows were reviewed with the family. Every program stays unverified."
        : "Checked the saved family record and labeled missing items."),
    boundariesAcknowledged: true,
    recordedBy: "op-1",
  };
}

function intakeDone(athleteId: string): ProofSprintCaseState {
  return confirmEligibility(createInitialCaseState({ athleteId }), {
    evidence: {
      basis: "guardian_for_youth",
      intakeCompletedAt: "2026-09-06T12:00:00.000Z",
      consentCompletedAt: "2026-09-06T12:05:00.000Z",
      intakeSummary: "Football WR, class of 2028.",
      consentSummary: "Linked parent or guardian saved the current acknowledgements.",
      ageBand: "ages_13_17",
    },
    confirmedBy: "op-1",
    confirmedAt: new Date("2026-09-06T12:30:00.000Z"),
  });
}

function acceptedCase(athleteId: string) {
  return acceptComplimentaryCase(
    intakeDone(athleteId),
    { acceptedAt: new Date("2026-09-06T13:00:00.000Z") },
  );
}

function withReviewHeld(state: ProofSprintCaseState): ProofSprintCaseState {
  const scheduled = recordReviewScheduled(state, {
    notes: "Family picked a time by phone.",
    reviewAt: "2026-09-08T10:00:00.000Z",
  });
  return recordReviewCompleted(scheduled, {
    heldAt: new Date("2026-09-08T10:20:00.000Z"),
    completedBy: "op-1",
    notes: "Walked through the FitMap and the open film gap.",
  });
}

describe("proof sprint complimentary lifecycle", () => {
  it("does not start the 72-hour clock until intake, consent, and operator accept", () => {
    const base = intakeDone("athlete-1");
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
    expect(deriveServiceStatus(accepted)).toBe("review");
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
      intakeDone("athlete-1"),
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
    const state = intakeDone("athlete-1");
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

    const approved = approveDeliverable(accepted, "fitmap", {
      approvedBy: "op-1",
      evidence: evidenceFor("fitmap"),
    });
    expect(isManuallyChecked(approved.approvals.fitmap)).toBe(true);
    expect(approved.approvals.fitmap.evidence?.kind).toBe("saved_record");
    expect(deriveServiceStatus(approved)).toBe("preparation");
  });

  it("reaches ready only after every deliverable is approved, then delivered", () => {
    let state = acceptComplimentaryCase(
      intakeDone("athlete-1"),
      { acceptedAt: new Date("2026-09-06T13:00:00.000Z") },
    );
    expect(markDelivered(state).deliveredAt).toBeNull();
    expect(
      approveDeliverable(state, "review", { approvedBy: "op-1", evidence: evidenceFor("review") }),
    ).toBe(state);
    state = withReviewHeld(state);
    for (const key of DELIVERABLE_KEYS) {
      state = approveDeliverable(state, key, {
        approvedBy: "op-1",
        evidence: evidenceFor(key),
      });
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
    expect(actions).toContain(
      'requireAthleteOwnerOrGuardian(store, athleteId, "athlete_and_guardian")',
    );
    expect(actions).toContain("evidenceRefusal");
    expect(actions).not.toContain("assertDemoMutationAllowed");
    expect(actions).not.toContain("searchParams");
    expect(actions).not.toContain("stripe");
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
    expect(casesPage).toContain("OperatorEvidenceApprovalForm");
    expect(casesPage).toContain("data-service-status");
    expect(unlockPage).toContain("unlockOperatorSessionAction");
    expect(unlockPage).toContain('type="password"');
    expect(auth).toContain("assertOperatorCredentialPresented");
    expect(auth).toContain("hasValidOperatorSession");
    expect(auth).not.toContain("assertOperatorUiEnabled");
  });

  it("moves intake, review, preparation, ready, and delivered without starting outreach", () => {
    const intake = createInitialCaseState({ athleteId: "athlete-1" });
    expect(deriveServiceStatus(intake)).toBe("intake");
    const waiting = intakeDone("athlete-1");
    expect(deriveServiceStatus(waiting)).toBe("intake");
    let state = acceptedCase("athlete-1");
    expect(deriveServiceStatus(state)).toBe("review");
    state = approveDeliverable(state, "athleteGraph", {
      approvedBy: "op-1",
      evidence: evidenceFor("athleteGraph"),
    });
    expect(deriveServiceStatus(state)).toBe("preparation");
    state = withReviewHeld(state);
    for (const key of DELIVERABLE_KEYS) {
      if (!state.approvals[key].approvedAt) {
        state = approveDeliverable(state, key, {
          approvedBy: "op-1",
          evidence: evidenceFor(key),
        });
      }
    }
    expect(deriveServiceStatus(state)).toBe("ready");
    state = markDelivered(state, new Date("2026-09-08T13:00:00.000Z"));
    expect(deriveServiceStatus(state)).toBe("delivered");
    expect(state.deliveryAcknowledgement.acknowledgedAt).toBeNull();
  });

  it("rejects an unsupported recruiting claim and a FitMap note that hides verification", () => {
    const state = acceptedCase("athlete-1");
    const claimed = evidenceFor(
      "fitmap",
      "This athlete has a guaranteed scholarship and a roster spot.",
    );
    expect(evidenceRefusal("fitmap", claimed, new Date("2026-09-07T00:00:00.000Z"))).toMatch(
      /unsupported/i,
    );
    expect(approveDeliverable(state, "fitmap", { approvedBy: "op-1", evidence: claimed })).toBe(
      state,
    );
    const unlabeled = evidenceFor("fitmap", "The shortlist looks complete for this athlete.");
    expect(evidenceRefusal("fitmap", unlabeled, new Date("2026-09-07T00:00:00.000Z"))).toMatch(
      /verified or left unverified/i,
    );
    const manual = evidenceFor(
      "fitmap",
      "Family film note was reviewed. Programs without a fresh official check stay unverified.",
    );
    manual.sourceLabel = "Manual evidence note";
    const uncited = evidenceFor(
      "fitmap",
      "Family film note was source checked. Programs without a public page stay unverified.",
    );
    uncited.sourceLabel = "Manual evidence note";
    expect(evidenceRefusal("fitmap", uncited, new Date("2026-09-07T00:00:00.000Z"))).toMatch(
      /official https source/i,
    );
    const approved = approveDeliverable(state, "fitmap", { approvedBy: "op-1", evidence: manual });
    expect(approved.approvals.fitmap.evidence?.kind).toBe("manual_note");
  });

  it("records delivery acknowledgement only after delivery and only on that athlete", () => {
    const open = acceptedCase("athlete-a");
    expect(acknowledgeDelivery(open, { acknowledgedBy: "guardian-1" })).toBe(open);
    const delivered = markDelivered(
      DELIVERABLE_KEYS.reduce(
        (state, key) =>
          approveDeliverable(state, key, { approvedBy: "op-1", evidence: evidenceFor(key) }),
        withReviewHeld(acceptedCase("athlete-a")),
      ),
      new Date("2026-09-08T13:00:00.000Z"),
    );
    const acked = acknowledgeDelivery(delivered, {
      acknowledgedBy: "guardian-1",
      acknowledgedAt: new Date("2026-09-08T15:00:00.000Z"),
    });
    expect(acked.deliveryAcknowledgement).toEqual({
      acknowledgedAt: "2026-09-08T15:00:00.000Z",
      acknowledgedBy: "guardian-1",
    });
    expect(acknowledgeDelivery(acked, { acknowledgedBy: "someone-else" })).toBe(acked);
    const other = acceptedCase("athlete-b");
    expect(other.athleteId).not.toBe(acked.athleteId);
    expect(other.approvals.fitmap.approvedAt).toBeNull();
    const store = readFileSync(path.join(process.cwd(), "src/lib/launch-fulfillment/store.ts"), "utf8");
    expect(store).toContain("raw.athleteId !== athleteId");
    expect(normalizeCaseState({ athleteId: "athlete-a" }, "athlete-a").athleteId).toBe("athlete-a");
  });
});
