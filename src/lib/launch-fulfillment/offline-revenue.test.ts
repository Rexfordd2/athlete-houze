import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildProofChecklist } from "@/lib/recruiting-board/proof-checklist";
import { evaluateEligibility, UNDER_13_REFUSAL, type EligibilityFacts } from "./eligibility";
import { savedRecordRefusal } from "./evidence";
import {
  acceptCommercialCase,
  acceptComplimentaryCase,
  appendLedgerEntry,
  approveDeliverable,
  canOperatorAccept,
  casePaymentSummary,
  confirmEligibility,
  createInitialCaseState,
  DELIVERABLE_KEYS,
  deliverableBlocker,
  deliveryBlocker,
  deriveLifecycle,
  hasCheckedAge,
  markDelivered,
  normalizeCaseState,
  recordAgeCheck,
  recordReviewCompleted,
  recordReviewScheduled,
  reserveAppointment,
  serviceNextAction,
  type EligibilityEvidence,
  type ProofSprintCaseState,
} from "./lifecycle";
import { computeProofSprintCommercialMetrics, receiptLedgerCsv } from "./metrics";
import {
  buildPaymentEntry,
  buildVoidEntry,
  parseDollarsToCents,
  paymentRefusal,
  refundRefusal,
  voidRefusal,
  type PaymentDraft,
} from "./payments";
import { buildCasePlan } from "./plan";
import { PROOF_SPRINT } from "@/lib/launch/offer";

const PUBLIC_PRICE = PROOF_SPRINT.priceCents;

const NOW = new Date("2026-11-10T18:00:00.000Z");

const EVIDENCE: EligibilityEvidence = {
  basis: "guardian_for_youth",
  intakeCompletedAt: "2026-11-01T15:00:00.000Z",
  consentCompletedAt: "2026-11-01T15:02:00.000Z",
  intakeSummary: "Football WR, class of 2028.",
  consentSummary: "Linked parent or guardian saved the current acknowledgements.",
  ageBand: "ages_13_17",
};

function draft(overrides: Partial<PaymentDraft> = {}): PaymentDraft {
  return {
    amountCents: PUBLIC_PRICE,
    collectedOn: "2026-11-09",
    method: "cash",
    reference: "RCPT-1001",
    note: null,
    ...overrides,
  };
}

function commercialCase(athleteId = "athlete-a"): ProofSprintCaseState {
  return createInitialCaseState({
    athleteId,
    accessPath: "commercial_reservation",
    openedAt: "2026-11-02T10:00:00.000Z",
    openedBy: "op-1",
    accessNote: "Requested at the Saturday camp",
  });
}

function eligible(state: ProofSprintCaseState): ProofSprintCaseState {
  return confirmEligibility(state, {
    evidence: EVIDENCE,
    confirmedBy: "op-1",
    confirmedAt: new Date("2026-11-08T12:00:00.000Z"),
  });
}

function pay(
  state: ProofSprintCaseState,
  id: string,
  at: string,
  overrides: Partial<PaymentDraft> = {},
  kind: "payment" | "refund" = "payment",
): ProofSprintCaseState {
  return appendLedgerEntry(
    state,
    buildPaymentEntry({ id, kind, draft: draft(overrides), recordedBy: "op-1", recordedAt: new Date(at) }),
  );
}

function holdReview(state: ProofSprintCaseState): ProofSprintCaseState {
  const scheduled = recordReviewScheduled(state, { notes: "Booked by phone.", reviewAt: "2026-11-11T16:00:00.000Z" });
  return recordReviewCompleted(scheduled, {
    heldAt: new Date("2026-11-11T16:20:00.000Z"),
    completedBy: "op-1",
    notes: "Walked through the FitMap and open film gap.",
  });
}

function approveAll(state: ProofSprintCaseState): ProofSprintCaseState {
  return DELIVERABLE_KEYS.reduce(
    (current, key) =>
      approveDeliverable(current, key, {
        approvedBy: "op-1",
        approvedAt: new Date("2026-11-11T17:00:00.000Z"),
        evidence: {
          sourceLabel: "Manual evidence note",
          observedAt: "2026-11-10",
          statement:
            key === "fitmap"
              ? "Checked each program page. Two programs stay unverified."
              : "Checked the saved family record and labeled missing items.",
          boundariesAcknowledged: true,
          recordedBy: "op-1",
        },
      }),
    state,
  );
}

describe("offline payment ledger", () => {
  const empty = casePaymentSummary(eligible(commercialCase()));

  it("refuses payment on a complimentary case so it can never become paid", () => {
    const comped = createInitialCaseState({ athleteId: "athlete-c" });
    expect(
      paymentRefusal({
        draft: draft(),
        summary: casePaymentSummary(comped),
        priceCents: comped.priceCents,
        complimentary: true,
        usedReferences: new Set(),
        now: NOW,
      }),
    ).toMatch(/complimentary/i);
    const entry = buildPaymentEntry({ id: "p1", kind: "payment", draft: draft(), recordedBy: "op-1" });
    expect(appendLedgerEntry(comped, entry)).toBe(comped);
    expect(casePaymentSummary(comped).status).toBe("comped");
  });

  it("rejects card numbers, bank details, future dates, overpayment, and reused receipts", () => {
    const base = { summary: empty, priceCents: PUBLIC_PRICE, complimentary: false, usedReferences: new Set<string>(), now: NOW };
    expect(paymentRefusal({ ...base, draft: draft({ reference: "4111111111111111" }) })).toMatch(/reference|card/i);
    expect(paymentRefusal({ ...base, draft: draft({ reference: "4111 1111 1111 1111" }) })).toMatch(/card|reference/i);
    expect(paymentRefusal({ ...base, draft: draft({ note: "routing 021000021 acct 12345" }) })).toMatch(/card, bank/i);
    expect(paymentRefusal({ ...base, draft: draft({ note: "CVV 123" }) })).toMatch(/card, bank/i);
    expect(paymentRefusal({ ...base, draft: draft({ collectedOn: "2026-12-25" }) })).toMatch(/future/i);
    expect(paymentRefusal({ ...base, draft: draft({ amountCents: 20_000 }) })).toMatch(/balance due/i);
    expect(paymentRefusal({ ...base, draft: draft({ method: "stripe_link" }) })).toMatch(/how the payment/i);
    expect(
      paymentRefusal({ ...base, usedReferences: new Set(["RCPT-1001"]), draft: draft({ reference: "rcpt-1001" }) }),
    ).toMatch(/counted twice/i);
    expect(paymentRefusal({ ...base, draft: draft() })).toBeNull();
  });

  it("treats a partial amount as a deposit and starts paid only when the balance is recorded", () => {
    let state = eligible(commercialCase());
    state = pay(state, "p1", "2026-11-08T13:00:00.000Z", { amountCents: 5_000, reference: "RCPT-1" });
    expect(casePaymentSummary(state)).toMatchObject({ status: "deposit_recorded", netCents: 5_000, balanceDueCents: PUBLIC_PRICE - 5_000 });
    state = pay(state, "p2", "2026-11-09T13:00:00.000Z", { amountCents: PUBLIC_PRICE - 5_000, reference: "RCPT-2" });
    expect(casePaymentSummary(state)).toMatchObject({
      status: "paid_offline",
      netCents: PUBLIC_PRICE,
      balanceDueCents: 0,
      fullyPaidAt: "2026-11-09T13:00:00.000Z",
    });
  });

  it("corrects an entry by appending a void, keeping both entries", () => {
    let state = pay(eligible(commercialCase()), "p1", "2026-11-08T13:00:00.000Z", { amountCents: 1_500 });
    const summary = casePaymentSummary(state);
    expect(voidRefusal({ ledger: state.payments, summary, entryId: "p1", reason: "short" })).toMatch(/at least 10/);
    expect(voidRefusal({ ledger: state.payments, summary, entryId: "p1", reason: "Typed $15 instead of $149." })).toBeNull();
    state = appendLedgerEntry(state, buildVoidEntry({ id: "v1", entryId: "p1", reason: "Typed $15 instead of $149.", recordedBy: "op-1" }));
    expect(state.payments.map((entry) => entry.id)).toEqual(["p1", "v1"]);
    expect(casePaymentSummary(state)).toMatchObject({ status: "not_collected", netCents: 0 });
    expect(
      voidRefusal({ ledger: state.payments, summary: casePaymentSummary(state), entryId: "p1", reason: "Second correction attempt" }),
    ).toMatch(/already corrected/);
  });

  it("records a refund without losing the payment and blocks new payment afterward", () => {
    let state = pay(eligible(commercialCase()), "p1", "2026-11-08T13:00:00.000Z");
    const summary = casePaymentSummary(state);
    const refund = draft({ reference: "RF-1", note: "Family moved out of state before start." });
    expect(refundRefusal({ draft: { ...refund, amountCents: 20_000 }, summary, complimentary: false, usedReferences: new Set(), now: NOW })).toMatch(/exceed/);
    expect(refundRefusal({ draft: { ...refund, note: "moved" }, summary, complimentary: false, usedReferences: new Set(), now: NOW })).toMatch(/why/);
    expect(refundRefusal({ draft: refund, summary, complimentary: false, usedReferences: new Set(), now: NOW })).toBeNull();
    state = pay(state, "r1", "2026-11-09T13:00:00.000Z", { reference: "RF-1", note: "Family moved out of state before start." }, "refund");
    expect(state.payments).toHaveLength(2);
    expect(casePaymentSummary(state)).toMatchObject({ status: "refunded", collectedCents: PUBLIC_PRICE, refundedCents: PUBLIC_PRICE, netCents: 0 });
    expect(deriveLifecycle(state)).toBe("refunded");
    expect(
      paymentRefusal({ draft: draft({ reference: "RCPT-9" }), summary: casePaymentSummary(state), priceCents: PUBLIC_PRICE, complimentary: false, usedReferences: new Set(), now: NOW }),
    ).toMatch(/refund/i);
    expect(voidRefusal({ ledger: state.payments, summary: casePaymentSummary(state), entryId: "p1", reason: "Wrong case selected here" })).toMatch(/refund first/);
  });

  it("parses dollar input into integer cents", () => {
    expect(parseDollarsToCents("150")).toBe(15_000);
    expect(parseDollarsToCents("$75.5")).toBe(7_550);
    expect(parseDollarsToCents("1,000.00")).toBe(100_000);
    expect(parseDollarsToCents("-5")).toBeNull();
    expect(parseDollarsToCents("12.345")).toBeNull();
    expect(parseDollarsToCents("abc")).toBeNull();
    expect(parseDollarsToCents("149")).toBe(14_900);
  });

  it("keeps a previously opened $150 case on that contract and settles a new case at $149", () => {
    expect(PUBLIC_PRICE).toBe(14_900);
    const opened = createInitialCaseState({
      athleteId: "historical-150",
      accessPath: "commercial_reservation",
      priceCents: 15_000,
      openedAt: "2026-11-02T10:00:00.000Z",
      openedBy: "op-1",
    });
    const reloaded = normalizeCaseState(
      { ...opened, payments: opened.payments },
      opened.athleteId,
    );
    expect(reloaded.priceCents).toBe(15_000);

    let historical = pay(eligible(reloaded), "h1", "2026-11-08T13:00:00.000Z", {
      amountCents: 14_900,
      reference: "HIST-149",
    });
    expect(casePaymentSummary(historical)).toMatchObject({
      status: "deposit_recorded",
      netCents: 14_900,
      balanceDueCents: 100,
    });
    historical = pay(historical, "h2", "2026-11-09T13:00:00.000Z", {
      amountCents: 100,
      reference: "HIST-BAL",
    });
    expect(casePaymentSummary(historical)).toMatchObject({
      status: "paid_offline",
      netCents: 15_000,
      balanceDueCents: 0,
    });
    expect(normalizeCaseState(historical, historical.athleteId).priceCents).toBe(15_000);

    const fresh = createInitialCaseState({
      athleteId: "new-149",
      accessPath: "commercial_reservation",
    });
    expect(fresh.priceCents).toBe(14_900);
    const paid = pay(eligible(fresh), "n1", "2026-11-09T13:00:00.000Z", { reference: "NEW-149" });
    expect(casePaymentSummary(paid)).toMatchObject({
      status: "paid_offline",
      netCents: 14_900,
      balanceDueCents: 0,
    });
    expect(casePaymentSummary(historical).netCents).toBe(15_000);
  });
});

describe("commercial 72-hour clock", () => {
  it("never invents intake or consent times when a case is opened", () => {
    const state = commercialCase();
    expect(state.intakeCompletedAt).toBeNull();
    expect(state.consentCompletedAt).toBeNull();
    expect(state.paymentRequired).toBe(true);
    expect(state.priceCents).toBe(PUBLIC_PRICE);
    expect(deriveLifecycle(state)).toBe("intake_incomplete");
  });

  it("takes intake and consent times from saved records and never overwrites them", () => {
    const state = eligible(commercialCase());
    expect(state.intakeCompletedAt).toBe(EVIDENCE.intakeCompletedAt);
    expect(state.consentCompletedAt).toBe(EVIDENCE.consentCompletedAt);
    const again = confirmEligibility(state, {
      evidence: { ...EVIDENCE, intakeCompletedAt: "2026-11-09T00:00:00.000Z" },
      confirmedBy: "op-2",
    });
    expect(again).toBe(state);
  });

  it("waits for full payment after acceptance, then starts at the payment", () => {
    let state = acceptCommercialCase(eligible(commercialCase()), {
      acceptedBy: "op-1",
      acceptedAt: new Date("2026-11-08T14:00:00.000Z"),
    });
    expect(deriveLifecycle(state)).toBe("awaiting_payment");
    expect(state.clockStartedAt).toBeNull();
    expect(serviceNextAction(state).reason).toMatch(/nothing is charged online/i);
    state = pay(state, "p1", "2026-11-09T13:00:00.000Z", { amountCents: 5_000, reference: "D-1" });
    expect(state.clockStartedAt).toBeNull();
    state = pay(state, "p2", "2026-11-09T15:00:00.000Z", { amountCents: PUBLIC_PRICE - 5_000, reference: "D-2" });
    expect(state.clockStartedAt).toBe("2026-11-09T15:00:00.000Z");
    expect(state.dueAt).toBe("2026-11-12T15:00:00.000Z");
    expect(deriveLifecycle(state)).toBe("in_review");
  });

  it("starts at acceptance when payment was recorded first", () => {
    let state = pay(eligible(commercialCase()), "p1", "2026-11-08T13:00:00.000Z");
    expect(deriveLifecycle(state)).toBe("awaiting_acceptance");
    state = acceptCommercialCase(state, { acceptedBy: "op-1", acceptedAt: new Date("2026-11-08T16:00:00.000Z") });
    expect(state.clockStartedAt).toBe("2026-11-08T16:00:00.000Z");
  });

  it("never resets the clock on later edits", () => {
    let state = acceptCommercialCase(pay(eligible(commercialCase()), "p1", "2026-11-08T13:00:00.000Z"), {
      acceptedBy: "op-1",
      acceptedAt: new Date("2026-11-08T16:00:00.000Z"),
    });
    const started = state.clockStartedAt;
    state = reserveAppointment(state, {
      scheduledFor: "2026-11-12T16:00:00.000Z",
      locationLabel: "Field house",
      recordedBy: "op-1",
      recordedAt: NOW,
    });
    state = appendLedgerEntry(state, buildVoidEntry({ id: "v1", entryId: "p1", reason: "Recorded on the wrong day.", recordedBy: "op-1" }));
    state = pay(state, "p3", "2026-11-10T13:00:00.000Z", { reference: "RCPT-3" });
    expect(state.clockStartedAt).toBe(started);
  });

  it("refuses delivery until paid, all six deliverables are approved, and the review is held", () => {
    let state = acceptCommercialCase(pay(eligible(commercialCase()), "p1", "2026-11-08T13:00:00.000Z"), {
      acceptedBy: "op-1",
      acceptedAt: new Date("2026-11-08T16:00:00.000Z"),
    });
    expect(deliverableBlocker(state, "review")).toMatch(/held/);
    state = approveAll(state);
    expect(deliveryBlocker(state)).toMatch(/20-minute review/);
    state = approveAll(holdReview(state));
    expect(deliveryBlocker(state)).toBeNull();
    const unpaid = appendLedgerEntry(state, buildVoidEntry({ id: "v1", entryId: "p1", reason: "Receipt belonged to another family.", recordedBy: "op-1" }));
    expect(deliveryBlocker(unpaid)).toMatch(/full in-person payment/);
    expect(markDelivered(unpaid)).toBe(unpaid);
    const delivered = markDelivered(state, new Date("2026-11-11T18:00:00.000Z"), "op-1");
    expect(deriveLifecycle(delivered)).toBe("delivered");
  });

  it("closes a refunded case to deliverable work", () => {
    let state = acceptCommercialCase(pay(eligible(commercialCase()), "p1", "2026-11-08T13:00:00.000Z"), {
      acceptedBy: "op-1",
      acceptedAt: new Date("2026-11-08T16:00:00.000Z"),
    });
    state = pay(state, "r1", "2026-11-09T13:00:00.000Z", { reference: "RF-1", note: "Family cancelled before start." }, "refund");
    expect(deliverableBlocker(state, "athleteGraph")).toMatch(/refunded/);
    expect(deliveryBlocker(state)).toMatch(/refunded/);
  });

  it("keeps complimentary cases on their own rules", () => {
    const comped = acceptComplimentaryCase(
      confirmEligibility(createInitialCaseState({ athleteId: "athlete-c", accessNote: "Approved cohort" }), {
        evidence: EVIDENCE,
        confirmedBy: "op-1",
      }),
      { acceptedAt: new Date("2026-11-08T16:00:00.000Z"), acceptedBy: "op-1" },
    );
    expect(comped.clockStartedAt).toBe("2026-11-08T16:00:00.000Z");
    expect(acceptCommercialCase(commercialCase(), { acceptedBy: "op-1" }).operatorAcceptedAt).toBeNull();
    expect(acceptComplimentaryCase(eligible(commercialCase()), { acceptedBy: "op-1" }).operatorAcceptedAt).toBeNull();
  });
});

describe("commercial metrics", () => {
  function paidDelivered(id: string, deliveredAt: string): ProofSprintCaseState {
    const accepted = acceptCommercialCase(pay(eligible(commercialCase(id)), `${id}-p`, "2026-11-08T13:00:00.000Z", { reference: `R-${id}` }), {
      acceptedBy: "op-1",
      acceptedAt: new Date("2026-11-08T16:00:00.000Z"),
    });
    return markDelivered(approveAll(holdReview(accepted)), new Date(deliveredAt), "op-1");
  }

  it("counts only verified full payments, nets refunds, never double counts, and scores lateness", () => {
    const onTime = paidDelivered("a1", "2026-11-10T12:00:00.000Z");
    const late = paidDelivered("a2", "2026-11-12T12:00:00.000Z");
    const deposit = pay(eligible(commercialCase("a3")), "a3-p", "2026-11-08T13:00:00.000Z", { amountCents: 5_000, reference: "R-a3" });
    const refunded = pay(
      pay(eligible(commercialCase("a4")), "a4-p", "2026-11-08T13:00:00.000Z", { reference: "R-a4" }),
      "a4-r",
      "2026-11-09T13:00:00.000Z",
      { amountCents: PUBLIC_PRICE, reference: "RF-a4", note: "Family cancelled before start." },
      "refund",
    );
    const duplicate = pay(eligible(commercialCase("a5")), "a5-p", "2026-11-08T14:00:00.000Z", { reference: "R-a1" });
    const comped = acceptComplimentaryCase(
      confirmEligibility(createInitialCaseState({ athleteId: "a6" }), { evidence: EVIDENCE, confirmedBy: "op-1" }),
      { acceptedAt: new Date("2026-11-06T10:00:00.000Z") },
    );
    const metrics = computeProofSprintCommercialMetrics(
      [
        { packageId: "1", athleteId: "a1", athleteLabel: "A1", rowPaymentStatus: "paid_offline", state: onTime },
        { packageId: "2", athleteId: "a2", athleteLabel: "A2", rowPaymentStatus: "paid_offline", state: late },
        { packageId: "3", athleteId: "a3", athleteLabel: "A3", rowPaymentStatus: "deposit_recorded", state: deposit },
        { packageId: "4", athleteId: "a4", athleteLabel: "A4", rowPaymentStatus: "refunded", state: refunded },
        { packageId: "5", athleteId: "a5", athleteLabel: "A5", rowPaymentStatus: "paid_offline", state: duplicate },
        { packageId: "6", athleteId: "a6", athleteLabel: "A6", rowPaymentStatus: "comped", state: comped },
        { packageId: "7", athleteId: "a7", athleteLabel: "A7", rowPaymentStatus: "paid_offline", state: commercialCase("a7") },
      ],
      NOW,
    );
    expect(metrics.complimentaryCases).toBe(1);
    expect(metrics.depositOnlyAthletes).toBe(1);
    expect(metrics.refundedAthletes).toBe(1);
    expect(metrics.paidAthletes).toBe(3);
    expect(metrics.grossCollectedCents).toBe(PUBLIC_PRICE * 3 + 5_000);
    expect(metrics.refundedCents).toBe(PUBLIC_PRICE);
    expect(metrics.netRevenueCents).toBe(PUBLIC_PRICE * 2 + 5_000);
    expect(metrics.ledger.find((row) => row.entryId === "a5-p")?.duplicateOf).toBe("a1-p");
    expect(metrics.refundRate).toBeCloseTo(1 / 5);
    expect(metrics.deliveredOnTime).toBe(1);
    expect(metrics.deliveredLate).toBe(1);
    expect(metrics.overdueOpen).toBe(1);
    expect(metrics.missingDeliverableCases).toBe(1);
    expect(metrics.onTimeRate).toBeCloseTo(1 / 3);
    expect(metrics.unverifiedLegacyRows).toBe(1);
  });

  it("exports a CSV that cannot inject spreadsheet formulas", () => {
    const state = pay(eligible(commercialCase()), "p1", "2026-11-08T13:00:00.000Z", { note: "=HYPERLINK(\"x\")" });
    const metrics = computeProofSprintCommercialMetrics(
      [{ packageId: "1", athleteId: "athlete-a", athleteLabel: "+Jordan, Jr.", rowPaymentStatus: "paid_offline", state }],
      NOW,
    );
    const csv = receiptLedgerCsv(metrics.ledger);
    expect(csv.split("\n")[0]).toMatch(/^entry_id,case_id,athlete,kind,amount_usd/);
    expect(csv).toContain("\"'+Jordan, Jr.\"");
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("149.00");
  });
});

describe("eligibility from saved records", () => {
  const legal = { ready: true, privacyVersion: "2026-09-01", termsVersion: "2026-09-01" };
  function facts(overrides: Partial<EligibilityFacts> = {}): EligibilityFacts {
    return {
      athlete: {
        id: "athlete-a",
        displayName: "Jordan",
        classification: "high_school",
        gradYear: 2028,
        primarySport: "football",
        positionCode: "WR",
      },
      isDemoAthlete: false,
      holders: [{ userId: "guardian-1", relationshipType: "guardian", accountActive: true }],
      consents: [
        { userId: "guardian-1", documentType: "privacy", policyVersion: "2026-09-01", termsVersion: null, youthPath: false, guardianAcknowledged: false, athleteId: "athlete-a", createdAt: "2026-11-01T15:01:00.000Z" },
        { userId: "guardian-1", documentType: "terms", policyVersion: "2026-09-01", termsVersion: null, youthPath: false, guardianAcknowledged: false, athleteId: "athlete-a", createdAt: "2026-11-01T15:02:00.000Z" },
      ],
      firstSession: { id: "session-1", createdAt: "2026-11-01T15:00:00.000Z" },
      ...overrides,
    };
  }

  it("accepts a minor through a linked guardian and uses record times, not now", () => {
    const result = evaluateEligibility(facts(), legal, NOW);
    expect(result).toMatchObject({
      eligible: true,
      youth: true,
      sessionId: "session-1",
      evidence: {
        basis: "guardian_for_youth",
        intakeCompletedAt: "2026-11-01T15:00:00.000Z",
        consentCompletedAt: "2026-11-01T15:02:00.000Z",
      },
    });
  });

  it("refuses a minor without a guardian, under-13, non-football, stale consent, or no saved board", () => {
    const selfOnly = evaluateEligibility(
      facts({ holders: [{ userId: "guardian-1", relationshipType: "athlete_self", accountActive: true }] }),
      legal,
      NOW,
    );
    expect(selfOnly.eligible).toBe(false);
    const young = facts();
    young.athlete = { ...young.athlete!, gradYear: 2033 };
    expect(evaluateEligibility(young, legal, NOW)).toMatchObject({ eligible: false });
    const soccer = facts();
    soccer.athlete = { ...soccer.athlete!, primarySport: "soccer" };
    expect(evaluateEligibility(soccer, legal, NOW)).toMatchObject({ eligible: false });
    expect(evaluateEligibility(facts(), { ...legal, termsVersion: "2026-11-01" }, NOW)).toMatchObject({ eligible: false });
    expect(evaluateEligibility(facts({ firstSession: null }), legal, NOW)).toMatchObject({ eligible: false });
    expect(evaluateEligibility(facts({ isDemoAthlete: true }), legal, NOW)).toMatchObject({ eligible: false });
    expect(
      evaluateEligibility(facts({ holders: [{ userId: "guardian-1", relationshipType: "guardian", accountActive: false }] }), legal, NOW),
    ).toMatchObject({ eligible: false });
  });

  describe("age checked in person, because a class year cannot prove age", () => {
    const adultSelf = (): EligibilityFacts => {
      const base = facts({
        holders: [{ userId: "athlete-user", relationshipType: "athlete_self", accountActive: true }],
      });
      base.athlete = { ...base.athlete!, classification: "adult", gradYear: 2027 };
      base.consents = base.consents.map((row) => ({ ...row, userId: "athlete-user" }));
      return base;
    };

    it("refuses an under-13 check outright and saves no evidence", () => {
      const result = evaluateEligibility(facts(), legal, NOW, "under_13");
      expect(result).toEqual({ eligible: false, reasons: [UNDER_13_REFUSAL], youth: true });
      expect(evaluateEligibility(adultSelf(), legal, NOW, "under_13").eligible).toBe(false);
    });

    it("refuses a saved under-13 age answer whatever band is entered", () => {
      const saved = facts();
      saved.consents = [...saved.consents, { ...saved.consents[0], documentType: "privacy", ageGate: "under_thirteen" }];
      const result = evaluateEligibility(saved, legal, NOW, "ages_18_plus");
      expect(result.eligible).toBe(false);
      expect(result.eligible ? "" : result.reasons.join(" ")).toMatch(/saved age answer .* under 13/);
    });

    it("routes a 13 to 17 check through a guardian even when the record says adult", () => {
      expect(evaluateEligibility(adultSelf(), legal, NOW, "ages_13_17")).toMatchObject({
        eligible: false,
        youth: true,
        reasons: [expect.stringMatching(/parent or legal guardian/)],
      });
      const withGuardian = facts();
      withGuardian.athlete = { ...withGuardian.athlete!, classification: "adult" };
      expect(evaluateEligibility(withGuardian, legal, NOW, "ages_13_17")).toMatchObject({
        eligible: true,
        evidence: { basis: "guardian_for_youth", ageBand: "ages_13_17" },
      });
    });

    it("keeps a high-school record on the guardian route when 18 or older is entered", () => {
      expect(evaluateEligibility(facts(), legal, NOW, "ages_18_plus")).toMatchObject({
        eligible: true,
        youth: true,
        evidence: { basis: "guardian_for_youth", ageBand: "ages_18_plus" },
      });
      expect(evaluateEligibility(adultSelf(), legal, NOW, "ages_18_plus")).toMatchObject({
        eligible: true,
        youth: false,
        evidence: { basis: "adult_athlete", ageBand: "ages_18_plus" },
      });
    });

    it("blocks acceptance and delivery until the age check is recorded, then keeps saved times", () => {
      const { ageBand: _omitted, ...legacyEvidence } = EVIDENCE;
      void _omitted;
      const legacy = confirmEligibility(commercialCase(), {
        evidence: legacyEvidence,
        confirmedBy: "op-1",
        confirmedAt: new Date("2026-11-08T12:00:00.000Z"),
      });
      expect(hasCheckedAge(legacy)).toBe(false);
      expect(canOperatorAccept(legacy)).toBe(false);
      expect(acceptCommercialCase(legacy, { acceptedBy: "op-1" })).toBe(legacy);
      expect(deliveryBlocker(legacy)).toMatch(/age check/);

      const checked = recordAgeCheck(legacy, {
        evidence: { ...legacyEvidence, ageBand: "ages_13_17" },
        checkedBy: "op-2",
        checkedAt: new Date("2026-11-09T09:00:00.000Z"),
      });
      expect(checked.eligibility).toMatchObject({
        ageBand: "ages_13_17",
        ageCheckedAt: "2026-11-09T09:00:00.000Z",
        ageCheckedBy: "op-2",
        confirmedAt: "2026-11-08T12:00:00.000Z",
        intakeCompletedAt: EVIDENCE.intakeCompletedAt,
        consentCompletedAt: EVIDENCE.consentCompletedAt,
      });
      expect(canOperatorAccept(checked)).toBe(true);
      expect(recordAgeCheck(checked, { evidence: EVIDENCE, checkedBy: "op-3" })).toBe(checked);
      expect(hasCheckedAge(normalizeCaseState(JSON.parse(JSON.stringify(checked)), "athlete-a"))).toBe(true);
    });

    it("refuses a confirmation without a checked band and never stores under 13", () => {
      const actions = readFileSync(path.join(process.cwd(), "src/app/actions/proof-sprint-case-actions.ts"), "utf8");
      const confirm = actions.slice(actions.indexOf("export async function confirmProofSprintEligibilityAction"));
      const guard = confirm.slice(0, confirm.indexOf("checkProofSprintEligibility("));
      expect(guard).toContain("isPilotAgeBand(input.ageBand)");
      expect(guard).toMatch(/input\.ageBand === "under_13"\)\s*\{\s*return \{ success: false, error: UNDER_13_REFUSAL \}/);
      const bogus = normalizeCaseState(
        { eligibility: { ...EVIDENCE, ageBand: "under_13", ageCheckedAt: "2026-11-09T09:00:00.000Z", confirmedAt: "2026-11-09T09:00:00.000Z" } } as never,
        "athlete-a",
      );
      expect(hasCheckedAge(bogus)).toBe(false);
    });
  });
});

describe("case plan and saved-record evidence", () => {
  const gaps = buildProofChecklist([
    { athleteId: "athlete-a", proofItem: "Public film link", priority: "high", notes: "" },
  ]);

  it("builds the 14-day plan from this athlete's gaps and explains why", () => {
    const plan = buildCasePlan({ sessionId: "s1", proofGaps: gaps, targetCount: 5, verifiedTargetCount: 3, graphObservationCount: 0, unavailable: false });
    expect(plan.gapDriven).toBe(true);
    expect(plan.tasks.some((task) => /film/i.test(task.title))).toBe(true);
    expect(plan.tasks.some((task) => /2 FitMap programs/.test(task.title))).toBe(true);
    expect(plan.tasks.some((task) => /Athlete Graph/.test(task.title))).toBe(true);
    expect(plan.basis).toMatch(/1 missing-proof item/);
    const other = buildCasePlan({ sessionId: "s2", proofGaps: [], targetCount: 4, verifiedTargetCount: 4, graphObservationCount: 2, unavailable: false });
    expect(other.gapDriven).toBe(false);
    expect(other.tasks.map((task) => task.id)).not.toEqual(plan.tasks.map((task) => task.id));
    expect(buildCasePlan({ sessionId: null, proofGaps: [], targetCount: 0, verifiedTargetCount: 0, graphObservationCount: 0, unavailable: false }).basis).toMatch(/No Recruiting Board/);
  });

  it("refuses a saved-record source when that record does not exist", () => {
    const none = { sessionId: null, targetCount: 0, graphObservationCount: 0, unavailable: false };
    expect(savedRecordRefusal("Saved Athlete Graph", none)).toMatch(/no saved Athlete Graph/);
    expect(savedRecordRefusal("Saved Recruiting FitMap", none)).toMatch(/no FitMap targets/);
    expect(savedRecordRefusal("Saved 14-day plan", none)).toMatch(/no saved Recruiting Board/);
    expect(savedRecordRefusal("Manual evidence note", none)).toBeNull();
    expect(savedRecordRefusal("Saved Athlete Graph", { ...none, graphObservationCount: 1 })).toBeNull();
    expect(savedRecordRefusal("Saved Athlete Graph", { ...none, unavailable: true })).toMatch(/could not be read/);
  });
});

describe("payment authority and no-checkout boundaries", () => {
  const read = (relative: string) => readFileSync(path.join(process.cwd(), relative), "utf8");

  it("requires an authenticated operator for every money and case-control action", () => {
    const actions = read("src/app/actions/proof-sprint-case-actions.ts");
    const blocks = actions.split("export async function ").slice(1);
    const familyActions = new Set([
      "acknowledgeProofSprintDeliveryAction",
      "requestProofSprintReviewAction",
      "setProofSprintTaskCompletionAction",
    ]);
    expect(blocks.length).toBeGreaterThan(10);
    for (const block of blocks) {
      const name = block.slice(0, block.indexOf("("));
      if (familyActions.has(name)) {
        expect(block, name).not.toMatch(/appendLedgerEntry|buildPaymentEntry|acceptC|markDelivered|confirmEligibility/);
      } else {
        expect(block, name).toContain("await requireOperator()");
      }
    }
  });

  it("links the receipt ledger download inside the operator session cookie path", () => {
    const session = read("src/lib/dev/operator-session.ts");
    const cookiePath = session.match(/path: "([^"]+)"/)?.[1];
    expect(cookiePath).toBe("/dashboard");
    const board = read("src/app/dashboard/proof-sprint-cases/page.tsx");
    const href = board.match(/<a href="([^"]+)"[^>]*>\s*Download CSV/)?.[1];
    expect(href?.startsWith(`${cookiePath}/`), "the browser sends the unlock cookie with the download").toBe(true);
    const route = read(`src/app${href}/route.ts`);
    expect(route).toContain('from "@/app/api/operator/proof-sprint-ledger/route"');
    expect(read("src/app/api/operator/proof-sprint-ledger/route.ts")).toContain("await requireAuthenticatedOperator(store");
  });

  it("claims new receipt references across cases inside one locked transaction", () => {
    const store = read("src/lib/launch-fulfillment/store.ts");
    const actions = read("src/app/actions/proof-sprint-case-actions.ts");
    const locked = store.slice(store.indexOf("async function updateUnderReceiptLock"));
    expect(locked).toMatch(/getDb\(\)\.transaction\(async \(tx\) => \{\s*await tx\.execute\(lock\);\s*const rows = await tx\.execute\(update\);/);
    expect(locked).toMatch(/neon\.transaction\(\[\s*neon\.query\(lockQuery\.sql, lockQuery\.params\),\s*neon\.query\(updateQuery\.sql, updateQuery\.params\),\s*\]\)/);
    expect(store).toContain("pg_advisory_xact_lock(hashtext(");
    expect(store).toMatch(/and not \$\{referenceTakenElsewhere\(input\.packageId, claims\)\}/);
    expect(store).toContain("date_trunc('milliseconds', updated_at) = ${existing.updatedAt.toISOString()}::timestamptz");
    expect(store).toContain("correction ->> 'voidsEntryId' = entry ->> 'id'");
    expect(actions).toContain("claimReferences: addedReferences(current.state, result)");
    expect(actions).toMatch(/err instanceof ProofSprintReceiptReferenceError/);
  });

  it("derives stored payment columns only from the ledger", () => {
    const store = read("src/lib/launch-fulfillment/store.ts");
    expect(store).toContain("paymentColumnsFor(input.state)");
    expect(store).not.toMatch(/input\.paymentStatus/);
  });

  it("stores no card or bank fields in a ledger entry", () => {
    const entry = buildPaymentEntry({ id: "p1", kind: "payment", draft: draft(), recordedBy: "op-1" });
    expect(Object.keys(entry).sort()).toEqual(
      ["amountCents", "collectedOn", "id", "kind", "method", "note", "recordedAt", "recordedBy", "reference", "voidsEntryId"].sort(),
    );
  });

  it("has no online checkout path on the public, family, or operator pages", () => {
    for (const file of [
      "src/components/launch/ProofSprintPage.tsx",
      "src/app/proof-sprint/page.tsx",
      "src/app/dashboard/proof-sprint/page.tsx",
      "src/app/dashboard/proof-sprint-cases/page.tsx",
      "src/components/launch/ProofSprintOperatorForms.tsx",
      "src/components/launch/ProofSprintControls.tsx",
      "src/app/actions/proof-sprint-case-actions.ts",
    ]) {
      expect(read(file), file).not.toMatch(/stripe|checkout\.|buy\.stripe|payment_link|paymentLink/i);
    }
  });

  it("keeps a Home entry to an existing case when other work is the emphasized step", () => {
    expect(read("src/lib/next-step/load-next-step.ts")).toMatch(/recruitingAction,\s*sprint,/);
    expect(read("src/app/dashboard/page.tsx")).toContain("serviceCase={nextStep.sprint}");
    const overview = read("src/components/athlete-houze/AthleteOverviewHome.tsx");
    expect(overview).toContain("data-home-service-case");
    expect(overview).toContain('!nextStep.step?.id.startsWith("sprint:")');
    expect(overview).toContain("href={serviceCase.href}");
  });
});
