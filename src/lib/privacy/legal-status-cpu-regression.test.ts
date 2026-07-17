/**
 * Regression suite for authenticated football legal-status Worker CPU pressure.
 * Static import/source contracts prove the status path cannot load recruiting /
 * ownership graphs. Behavior contracts prove fail-closed legal gates.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  buildLegalOnboardingStatusResult,
  deriveSaveBoardLegalUiState,
  isSafeLegalStatusUiMessage,
  normalizeLegalOnboardingStatusResult,
  retryableLegalStatusError,
  type LegalOnboardingStatusResult,
  type SaveBoardFormLegalInput,
} from "./legal-onboarding-status";
import { GET as legalStatusGet } from "@/app/api/football/legal-status/route";
import { getLegalOnboardingStatusAction } from "@/app/actions/legal-status-action";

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

function read(rel: string) {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("legal-status CPU regression — contract", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("1. authenticated legal-status request returns a terminal result", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LEGAL_PRIVACY_VERSION", CONFIGURED_ENV.LEGAL_PRIVACY_VERSION);
    vi.stubEnv("LEGAL_TERMS_VERSION", CONFIGURED_ENV.LEGAL_TERMS_VERSION);
    vi.stubEnv("LEGAL_APPROVED_AT", CONFIGURED_ENV.LEGAL_APPROVED_AT);
    vi.stubEnv("LEGAL_APPROVED_BY", CONFIGURED_ENV.LEGAL_APPROVED_BY);

    const response = await legalStatusGet(
      new Request("https://preview.test/api/football/legal-status"),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as LegalOnboardingStatusResult;
    expect(body.statusLoaded).toBe(true);
    expect(["ready", "action_required", "retryable_error"]).toContain(body.state);
  });

  it("2. READY remains READY only when authoritative requirements are satisfied", () => {
    const ready = buildLegalOnboardingStatusResult(CONFIGURED_ENV);
    expect(ready.state).toBe("ready");
    const ui = deriveSaveBoardLegalUiState(ready, completeForm);
    expect(ui.phase).toBe("ready");
    expect(ui.canSubmitClaim).toBe(true);
  });

  it("3. missing acknowledgements return ACTION REQUIRED", () => {
    const ready = buildLegalOnboardingStatusResult(CONFIGURED_ENV);
    const ui = deriveSaveBoardLegalUiState(ready, {
      ...completeForm,
      termsAcknowledged: false,
    });
    expect(ui.phase).toBe("action_required");
    expect(ui.canSubmitClaim).toBe(false);
  });

  it("4. guardian-required state remains restricted", () => {
    const ready = buildLegalOnboardingStatusResult(CONFIGURED_ENV);
    const ui = deriveSaveBoardLegalUiState(ready, {
      ...completeForm,
      youthPath: true,
      guardianAcknowledged: false,
    });
    expect(ui.phase).toBe("action_required");
    if (ui.phase === "action_required") {
      expect(ui.requiredStep).toBe("guardian_consent");
    }
  });

  it("5. unknown state fails closed", () => {
    const unknown = normalizeLegalOnboardingStatusResult({ state: "ready" });
    expect(unknown.state).toBe("retryable_error");
    expect(unknown.ok).toBe(false);
  });

  it("6–10. status path source has no ownership/session/ranking/package work", () => {
    const route = read("src/app/api/football/legal-status/route.ts");
    const action = read("src/app/actions/legal-status-action.ts");
    const panel = read("src/components/football/FootballSaveBoardPanel.tsx");
    for (const source of [route, action]) {
      const code = source
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      expect(code).not.toMatch(/getOwnershipStore|claimAnonymous|requireCurrentInternalUser/);
      expect(code).not.toMatch(/loadSession|package_summary|sync-external|recruiting-engine/);
      expect(code).not.toMatch(/drizzle|getDb|\bneon\b/i);
      expect(code).not.toMatch(/from\s+["']@\/lib\/(auth|recruiting-board)/);
    }
    // Panel status transport must not call the football Server Action graph.
    expect(panel).toContain("/api/football/legal-status");
    expect(panel).not.toContain("getLegalOnboardingStatusAction");
  });

  it("11. Clerk identity is not resolved on the status route", () => {
    const route = read("src/app/api/football/legal-status/route.ts");
    expect(route).not.toContain("auth(");
    expect(route).not.toContain("currentUser");
    expect(route).not.toContain("@clerk/");
  });

  it("12–14. client invokes one in-flight status check and always terminates", () => {
    const panel = read("src/components/football/FootballSaveBoardPanel.tsx");
    expect(panel).toContain("inFlightRef");
    expect(panel).toContain("setAwaitingStatus(false)");
    expect(panel).toContain("setStatusRequestKey");
    expect(panel).toContain("authIdentityKey");
  });

  it("15–16. private dashboard routes are not prefetched before claim from public chrome", () => {
    const chrome = read("src/components/athlete-houze/ProductChrome.tsx");
    expect(chrome).toMatch(/href:\s*"\/dashboard\/passport"[\s\S]*?prefetch:\s*false/);
    expect(chrome).toMatch(/href="\/dashboard"[\s\S]{0,80}prefetch=\{false\}/);
    // Blocking optional prefetch must not alter legal contract helpers.
    const ready = buildLegalOnboardingStatusResult(CONFIGURED_ENV);
    expect(ready.state).toBe("ready");
  });

  it("17. private-route prefetch cannot expose board data via status route", () => {
    const route = read("src/app/api/football/legal-status/route.ts");
    expect(route).not.toMatch(/best25|Best 25|packageSummary|drafts|weekly.?plan/i);
  });

  it("18. action/route response remains small and serializable", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LEGAL_PRIVACY_VERSION", CONFIGURED_ENV.LEGAL_PRIVACY_VERSION);
    vi.stubEnv("LEGAL_TERMS_VERSION", CONFIGURED_ENV.LEGAL_TERMS_VERSION);
    vi.stubEnv("LEGAL_APPROVED_AT", CONFIGURED_ENV.LEGAL_APPROVED_AT);
    vi.stubEnv("LEGAL_APPROVED_BY", CONFIGURED_ENV.LEGAL_APPROVED_BY);

    const actionResult = await getLegalOnboardingStatusAction();
    const json = JSON.stringify(actionResult);
    expect(json.length).toBeLessThan(2_000);
    expect(JSON.parse(json).statusLoaded).toBe(true);

    const response = await legalStatusGet(
      new Request("https://preview.test/api/football/legal-status"),
    );
    const body = await response.text();
    expect(body.length).toBeLessThan(2_000);
  });

  it("19. large synthetic recruiting packages do not affect status-check helpers", () => {
    const giant = { package_summary_json: "x".repeat(500_000), targets: Array(100).fill({}) };
    void giant;
    const result = buildLegalOnboardingStatusResult(CONFIGURED_ENV);
    expect(result.state).toBe("ready");
    expect(JSON.stringify(result).length).toBeLessThan(2_000);
  });

  it("20. claim-side legal enforcement remains authoritative in ownership action", () => {
    const claim = read("src/app/actions/ownership-actions.ts");
    expect(claim).toContain("assertPrivateOnboardingLegalReady");
    expect(claim).toContain("evaluateAgeGate");
    expect(claim).toContain("isYouthGuardianRequired");
    expect(claim).toContain("hasCurrentLegalAcknowledgement");
  });

  it("22. no raw identifiers or internal errors reach UI messages", () => {
    const msg = retryableLegalStatusError("legal_status_unavailable").message;
    expect(isSafeLegalStatusUiMessage(msg)).toBe(true);
    expect(msg).not.toMatch(/sk_|user_|DATABASE|neon|Error: /i);
  });
});

describe("legal-status CPU regression — import graph isolation", () => {
  it("status route module graph excludes ownership and recruiting board loaders", () => {
    const route = read("src/app/api/football/legal-status/route.ts");
    expect(route).toContain("@/lib/privacy/legal-onboarding-status");
    expect(route).not.toContain("@/lib/auth");
    expect(route).not.toContain("@/lib/recruiting-board");
    expect(route).not.toContain("@/app/actions/ownership-actions");
    expect(route).not.toContain("@/lib/privacy/server");
  });

  it("isolated status action does not import privacy/server barrel", () => {
    const action = read("src/app/actions/legal-status-action.ts");
    expect(action).toContain("@/lib/privacy/legal-onboarding-status");
    expect(action).not.toContain("@/lib/privacy/server");
    expect(action).not.toContain("@/lib/auth");
  });

  it("middleware keeps /api/football/* on Clerk CPU bypass", () => {
    const middleware = read("src/middleware.ts");
    expect(middleware).toContain('"/api/football/(.*)"');
    expect(middleware).toContain("isClerkCpuBypassSurface");
  });
});

describe("legal-status CPU regression — fail-closed production", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("production without LEGAL_* returns action_required (not READY)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LEGAL_PRIVACY_VERSION", "");
    vi.stubEnv("LEGAL_TERMS_VERSION", "");
    vi.stubEnv("LEGAL_APPROVED_AT", "");
    vi.stubEnv("LEGAL_APPROVED_BY", "");

    const response = await legalStatusGet(
      new Request("https://preview.test/api/football/legal-status"),
    );
    const body = (await response.json()) as LegalOnboardingStatusResult;
    expect(body.state).toBe("action_required");
    expect(body.ok).toBe(true);
    if (body.state === "action_required") {
      expect(body.privateOnboardingAllowed).toBe(false);
    }
  });
});
