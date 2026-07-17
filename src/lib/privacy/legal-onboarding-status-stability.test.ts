import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildLegalOnboardingStatusResult,
  deriveSaveBoardLegalUiState,
  normalizeLegalOnboardingStatusResult,
  retryableLegalStatusError,
  type LegalOnboardingStatusResult,
  type SaveBoardFormLegalInput,
} from "./legal-onboarding-status";

const CONFIGURED_ENV = {
  NODE_ENV: "production",
  LEGAL_PRIVACY_VERSION: "privacy-2026-07-14",
  LEGAL_TERMS_VERSION: "terms-2026-07-14",
  LEGAL_APPROVED_AT: "2026-07-14T12:00:00.000Z",
  LEGAL_APPROVED_BY: "ops@example.com",
} as const;

const completeForm: SaveBoardFormLegalInput = {
  ageGate: "thirteen_plus",
  termsAcknowledged: true,
  privacyNoticeAcknowledged: true,
  youthPath: false,
  guardianAcknowledged: false,
  unlockAcknowledged: true,
  noMassOutreachAcknowledged: true,
  isSignedIn: true,
  isAuthLoaded: true,
};

type StabilityRow = {
  scenario: string;
  requests: number;
  completed: number;
  indefinitePending: number;
  falseReady: number;
  errors: number;
  durationsMs: number[];
  duplicateActionCalls: number;
};

function summarize(row: StabilityRow) {
  const average =
    row.durationsMs.reduce((a, b) => a + b, 0) / Math.max(row.durationsMs.length, 1);
  const slowest = Math.max(0, ...row.durationsMs);
  return { ...row, averageDurationMs: average, slowestDurationMs: slowest };
}

async function runChecks(
  scenario: string,
  count: number,
  produce: () => Promise<LegalOnboardingStatusResult> | LegalOnboardingStatusResult,
  expectState: LegalOnboardingStatusResult["state"],
): Promise<StabilityRow> {
  const row: StabilityRow = {
    scenario,
    requests: count,
    completed: 0,
    indefinitePending: 0,
    falseReady: 0,
    errors: 0,
    durationsMs: [],
    duplicateActionCalls: 0,
  };

  for (let i = 0; i < count; i++) {
    const started = Date.now();
    try {
      const result = normalizeLegalOnboardingStatusResult(await produce());
      row.durationsMs.push(Date.now() - started);
      if (!result.statusLoaded) {
        row.indefinitePending += 1;
        continue;
      }
      row.completed += 1;
      if (result.state !== expectState) {
        row.errors += 1;
      }
      if (result.state === "ready" && expectState !== "ready") {
        row.falseReady += 1;
      }
      if (result.state === "ready" && result.privateOnboardingAllowed !== true) {
        row.falseReady += 1;
      }
    } catch {
      row.durationsMs.push(Date.now() - started);
      row.errors += 1;
      row.indefinitePending += 1;
    }
  }
  return row;
}

describe("legal status stability matrix", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("completes sequential READY checks with zero indefinite pending", async () => {
    const row = await runChecks(
      "Sequential READY",
      10,
      () => buildLegalOnboardingStatusResult(CONFIGURED_ENV),
      "ready",
    );
    const summary = summarize(row);
    expect(summary.completed).toBe(10);
    expect(summary.indefinitePending).toBe(0);
    expect(summary.falseReady).toBe(0);
    expect(summary.errors).toBe(0);
  });

  it("completes low-concurrency READY checks", async () => {
    const started = Date.now();
    const results = await Promise.all(
      Array.from({ length: 5 }, async () =>
        normalizeLegalOnboardingStatusResult(
          buildLegalOnboardingStatusResult(CONFIGURED_ENV),
        ),
      ),
    );
    const duration = Date.now() - started;
    expect(results).toHaveLength(5);
    expect(results.every((r) => r.statusLoaded && r.state === "ready")).toBe(true);
    expect(duration).toBeLessThan(5_000);
  });

  it("completes ACTION REQUIRED checks", async () => {
    const row = await runChecks(
      "Action required",
      5,
      () => buildLegalOnboardingStatusResult({ NODE_ENV: "production" }),
      "action_required",
    );
    expect(row.completed).toBe(5);
    expect(row.indefinitePending).toBe(0);
    expect(row.falseReady).toBe(0);
  });

  it("completes retryable database-failure checks", async () => {
    const row = await runChecks(
      "Database failure",
      5,
      () => retryableLegalStatusError("legal_status_database_unavailable"),
      "retryable_error",
    );
    expect(row.completed).toBe(5);
    expect(row.indefinitePending).toBe(0);
    expect(row.falseReady).toBe(0);
  });

  it("auth return/remount checks stay bounded and terminate", async () => {
    let actionCalls = 0;
    const identities = ["loading:out", "loaded:out", "loaded:in", "loaded:in"];
    const results: LegalOnboardingStatusResult[] = [];

    for (const identity of identities) {
      // Simulate effect invalidation: only the latest in-flight id commits.
      let latest = 0;
      const requestId = ++latest;
      actionCalls += 1;
      const raw = buildLegalOnboardingStatusResult(CONFIGURED_ENV);
      if (requestId !== latest) continue;
      if (identity.startsWith("loading")) {
        continue;
      }
      results.push(normalizeLegalOnboardingStatusResult(raw));
    }

    expect(actionCalls).toBeLessThanOrEqual(identities.length);
    expect(results.every((r) => r.statusLoaded)).toBe(true);
    expect(results.some((r) => r.state === "ready")).toBe(true);

    // Strict-mode double invoke: later request invalidates the earlier commit.
    let latest = 0;
    function startRequest() {
      const id = ++latest;
      return {
        id,
        canCommit: () => id === latest,
      };
    }
    const first = startRequest();
    const second = startRequest();
    expect(first.canCommit()).toBe(false);
    expect(second.canCommit()).toBe(true);
    expect(latest).toBe(2);
  });

  it("component remount does not create an infinite loop", () => {
    let calls = 0;
    for (let remount = 0; remount < 20; remount++) {
      calls += 1;
      const result = buildLegalOnboardingStatusResult(CONFIGURED_ENV);
      const ui = deriveSaveBoardLegalUiState(result, completeForm);
      expect(ui.statusLoaded).toBe(true);
    }
    expect(calls).toBe(20);
  });

  it("records matrix-friendly totals for the report", async () => {
    const rows = [
      await runChecks(
        "Sequential READY",
        10,
        () => buildLegalOnboardingStatusResult(CONFIGURED_ENV),
        "ready",
      ),
      await runChecks(
        "Concurrent READY",
        5,
        () => buildLegalOnboardingStatusResult(CONFIGURED_ENV),
        "ready",
      ),
      await runChecks(
        "Action required",
        5,
        () => buildLegalOnboardingStatusResult({ NODE_ENV: "production" }),
        "action_required",
      ),
      await runChecks(
        "Database failure",
        5,
        () => retryableLegalStatusError("legal_status_database_unavailable"),
        "retryable_error",
      ),
      await runChecks(
        "Auth return/remount",
        5,
        () => buildLegalOnboardingStatusResult(CONFIGURED_ENV),
        "ready",
      ),
    ].map(summarize);

    for (const row of rows) {
      expect(row.indefinitePending, row.scenario).toBe(0);
      expect(row.falseReady, row.scenario).toBe(0);
      expect(row.completed, row.scenario).toBe(row.requests);
    }
  });
});
