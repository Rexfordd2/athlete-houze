import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE,
  PLACEHOLDER_PRIVACY_VERSION,
} from "./legal-documents";
import {
  buildLegalOnboardingStatusResult,
  deriveSaveBoardLegalUiState,
  isSafeLegalStatusUiMessage,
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

function assertSerializable(result: LegalOnboardingStatusResult) {
  const json = JSON.stringify(result);
  expect(json).toBeTruthy();
  const parsed = JSON.parse(json) as LegalOnboardingStatusResult;
  expect(parsed.statusLoaded).toBe(true);
  expect(parsed.state === "ready" || parsed.state === "action_required" || parsed.state === "retryable_error").toBe(
    true,
  );
}

describe("legal onboarding status contract", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("authenticated ready user receives ready", () => {
    const result = buildLegalOnboardingStatusResult(CONFIGURED_ENV);
    expect(result).toEqual(
      expect.objectContaining({
        ok: true,
        state: "ready",
        statusLoaded: true,
        privateOnboardingAllowed: true,
      }),
    );
    assertSerializable(result);
    const ui = deriveSaveBoardLegalUiState(result, completeForm);
    expect(ui.phase).toBe("ready");
    expect(ui.canSubmitClaim).toBe(true);
  });

  it("missing age attestation receives action_required", () => {
    const result = buildLegalOnboardingStatusResult(CONFIGURED_ENV);
    const ui = deriveSaveBoardLegalUiState(result, {
      ...completeForm,
      ageGate: "",
    });
    expect(ui.phase).toBe("action_required");
    if (ui.phase === "action_required") {
      expect(ui.requiredStep).toBe("age_attestation");
      expect(ui.canSubmitClaim).toBe(false);
    }
  });

  it("guardian-required user receives guardian_consent", () => {
    const result = buildLegalOnboardingStatusResult(CONFIGURED_ENV);
    const ui = deriveSaveBoardLegalUiState(result, {
      ...completeForm,
      youthPath: true,
      guardianAcknowledged: false,
    });
    expect(ui.phase).toBe("action_required");
    if (ui.phase === "action_required") {
      expect(ui.requiredStep).toBe("guardian_consent");
      expect(ui.canSubmitClaim).toBe(false);
    }
  });

  it("missing terms/privacy acceptance receives action_required", () => {
    const result = buildLegalOnboardingStatusResult(CONFIGURED_ENV);
    const missingPrivacy = deriveSaveBoardLegalUiState(result, {
      ...completeForm,
      privacyNoticeAcknowledged: false,
    });
    expect(missingPrivacy.phase).toBe("action_required");
    if (missingPrivacy.phase === "action_required") {
      expect(missingPrivacy.requiredStep).toBe("privacy_acceptance");
    }

    const missingTerms = deriveSaveBoardLegalUiState(result, {
      ...completeForm,
      termsAcknowledged: false,
    });
    expect(missingTerms.phase).toBe("action_required");
    if (missingTerms.phase === "action_required") {
      expect(missingTerms.requiredStep).toBe("terms_acceptance");
    }
  });

  it("unknown database / invalid payload status fails closed", () => {
    const unknown = normalizeLegalOnboardingStatusResult({
      ok: true,
      state: "mystery",
      statusLoaded: true,
    });
    expect(unknown.state).toBe("retryable_error");
    expect(unknown.statusLoaded).toBe(true);
    if (unknown.state === "retryable_error") {
      expect(unknown.ok).toBe(false);
    }

    const falseReady = normalizeLegalOnboardingStatusResult({
      ok: true,
      state: "ready",
      statusLoaded: true,
      privateOnboardingAllowed: false,
    });
    expect(falseReady.state).not.toBe("ready");
  });

  it("database failure returns retryable_error", () => {
    const result = retryableLegalStatusError("legal_status_database_unavailable");
    expect(result).toEqual(
      expect.objectContaining({
        ok: false,
        state: "retryable_error",
        statusLoaded: true,
        errorCode: "legal_status_database_unavailable",
      }),
    );
    assertSerializable(result);
  });

  it("Clerk failure returns a redacted error state", () => {
    const result = retryableLegalStatusError("legal_status_clerk_unavailable");
    expect(result.state).toBe("retryable_error");
    expect(isSafeLegalStatusUiMessage(result.message)).toBe(true);
    expect(result.message).not.toMatch(/sk_|pk_|user_/i);
  });

  it("every builder path returns a serializable result", () => {
    const ready = buildLegalOnboardingStatusResult(CONFIGURED_ENV);
    const blocked = buildLegalOnboardingStatusResult({ NODE_ENV: "production" });
    const boom = buildLegalOnboardingStatusResult(
      new Proxy(
        {},
        {
          get() {
            throw new Error("simulated env read failure with secret sk_test_abc");
          },
        },
      ) as NodeJS.ProcessEnv,
    );
    for (const result of [ready, blocked, boom]) {
      assertSerializable(result);
      if (result.state === "retryable_error" || result.state === "action_required") {
        expect(isSafeLegalStatusUiMessage(result.message)).toBe(true);
      }
    }
    expect(blocked.state).toBe("action_required");
    expect(boom.state).toBe("retryable_error");
  });

  it("client loading state always terminates", () => {
    expect(deriveSaveBoardLegalUiState(null, completeForm).phase).toBe("loading");
    const terminated = deriveSaveBoardLegalUiState(
      retryableLegalStatusError("legal_status_transport_failed"),
      completeForm,
    );
    expect(terminated.statusLoaded).toBe(true);
    expect(terminated.phase).not.toBe("loading");
  });

  it("READY enables Save board & continue", () => {
    const ui = deriveSaveBoardLegalUiState(
      buildLegalOnboardingStatusResult(CONFIGURED_ENV),
      completeForm,
    );
    expect(ui.phase).toBe("ready");
    if (ui.phase === "ready") {
      expect(ui.ctaLabel).toBe("Save board & continue");
      expect(ui.canSubmitClaim).toBe(true);
    }
  });

  it("ACTION REQUIRED does not enable claim submission", () => {
    const ui = deriveSaveBoardLegalUiState(
      buildLegalOnboardingStatusResult({ NODE_ENV: "production" }),
      completeForm,
    );
    expect(ui.phase).toBe("action_required");
    expect(ui.canSubmitClaim).toBe(false);
    if (ui.phase === "action_required") {
      expect(ui.message).toBe(PRIVATE_ONBOARDING_LEGAL_BLOCKED_MESSAGE);
    }
  });

  it("RETRYABLE ERROR shows Retry", () => {
    const ui = deriveSaveBoardLegalUiState(
      retryableLegalStatusError("legal_status_transport_failed"),
      completeForm,
    );
    expect(ui.phase).toBe("retryable_error");
    if (ui.phase === "retryable_error") {
      expect(ui.ctaLabel).toBe("Retry document status");
      expect(ui.canSubmitClaim).toBe(false);
    }
  });

  it("production pending documents never become READY", () => {
    const result = buildLegalOnboardingStatusResult({
      NODE_ENV: "production",
      LEGAL_PRIVACY_VERSION: PLACEHOLDER_PRIVACY_VERSION,
      LEGAL_TERMS_VERSION: "terms-2026-07-14",
      LEGAL_APPROVED_AT: "2026-07-14T12:00:00.000Z",
      LEGAL_APPROVED_BY: "ops@example.com",
    });
    expect(result.state).toBe("action_required");
  });

  it("undefined / empty action payloads fail closed", () => {
    expect(normalizeLegalOnboardingStatusResult(undefined).state).toBe(
      "retryable_error",
    );
    expect(normalizeLegalOnboardingStatusResult(null).state).toBe(
      "retryable_error",
    );
  });
});

describe("Save Board panel status loading regression", () => {
  const panelSource = readFileSync(
    path.join(
      process.cwd(),
      "src/components/football/FootballSaveBoardPanel.tsx",
    ),
    "utf8",
  );
  const actionSource = readFileSync(
    path.join(process.cwd(), "src/app/actions/legal-status-action.ts"),
    "utf8",
  );
  const routeSource = readFileSync(
    path.join(process.cwd(), "src/app/api/football/legal-status/route.ts"),
    "utf8",
  );

  it("terminates loading on transport rejection (no catch-less .then)", () => {
    expect(panelSource).toContain("legal_status_transport_failed");
    expect(panelSource).toContain("retryableLegalStatusError");
    expect(panelSource).not.toMatch(
      /void getLegalOnboardingStatusAction\(\)\.then\(\(status\) => \{/,
    );
  });

  it("Retry invokes a fresh status check", () => {
    expect(panelSource).toContain("Retry document status");
    expect(panelSource).toContain("setStatusRequestKey");
    expect(panelSource).toContain("statusRequestKey");
  });

  it("authentication transition triggers a fresh status check", () => {
    expect(panelSource).toContain("authIdentityKey");
    expect(panelSource).toContain("isLoaded, authIdentityKey, statusRequestKey");
  });

  it("uses the lightweight /api/football/legal-status transport", () => {
    expect(panelSource).toContain("/api/football/legal-status");
    expect(panelSource).toContain('method: "GET"');
    expect(panelSource).not.toContain("getLegalOnboardingStatusAction");
  });

  it("isolated status action always returns a normalized serializable result", () => {
    expect(actionSource).toContain("buildLegalOnboardingStatusResult");
    expect(actionSource).toContain("normalizeLegalOnboardingStatusResult");
    expect(actionSource).toContain("retryableLegalStatusError");
    expect(actionSource).toMatch(
      /getLegalOnboardingStatusAction\(\): Promise<LegalOnboardingStatusResult>/,
    );
  });

  it("status route and action create no ownership or Neon work", () => {
    for (const source of [actionSource, routeSource]) {
      const code = source
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      expect(code).not.toMatch(
        /ensureInternalUser|createOwnedAthlete|claimAnonymous|getOwnershipStore|requireCurrentInternalUser/,
      );
      expect(code).not.toContain("auth(");
      expect(code).not.toMatch(/\bneon\b|DATABASE|drizzle/i);
      expect(code).not.toMatch(/package_summary|sync-external/);
      expect(code).not.toMatch(/from\s+["']@\/lib\/recruiting-board/);
    }
  });

  it("claim path cannot proceed while UI is non-ready", () => {
    expect(panelSource).toContain("!ui.canSubmitClaim");
    expect(panelSource).toContain('ui.phase !== "ready"');
  });

  it("UI messages stay redacted", () => {
    expect(panelSource).not.toMatch(/sk_test_|CLERK_SECRET|claimToken!/);
  });
});

describe("hanging statusLoaded pattern is rejected", () => {
  it("old catch-less cancelled pattern would leave statusLoaded false", async () => {
    let statusLoaded = false;
    const cancelled = true;
    const rejected = Promise.reject(new Error("transport"));
    await rejected
      .then(() => {
        if (cancelled) return;
        statusLoaded = true;
      })
      .catch(() => {
        /* old panel omitted this — statusLoaded stays false */
      });
    expect(statusLoaded).toBe(false);

    // New contract: transport failure still terminates loading.
    const ui = deriveSaveBoardLegalUiState(
      retryableLegalStatusError("legal_status_transport_failed"),
      completeForm,
    );
    expect(ui.statusLoaded).toBe(true);
    expect(ui.phase).toBe("retryable_error");
  });
});
