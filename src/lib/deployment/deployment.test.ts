import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildStaticHealthPayload } from "@/lib/athlete-houze/health";
import {
  buildPublicHealthPayload,
  containsSecretLeak,
  getDeploymentReadiness,
  getDeploymentRuntimeConfig,
  validateDeploymentEnv,
} from "@/lib/deployment";
import {
  assertDemoMutationAllowed,
  assertDemoResetAllowed,
  DemoResetBlockedError,
  isDemoResetEnabled,
} from "@/lib/dev/mvp-guards";
import { containsUnsafePii } from "@/lib/demo/types";

const docsDir = path.join(process.cwd(), "docs");

describe("deployment env validation", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("validateDeploymentEnv redacts DATABASE_URL and API keys", () => {
    vi.stubEnv("DATABASE_URL", "postgresql://user:secret@host/db");
    vi.stubEnv("OPENAI_API_KEY", "sk-testkey1234567890");
    vi.stubEnv("APP_ENV", "demo_readonly");

    const result = validateDeploymentEnv();
    const serialized = JSON.stringify(result);

    expect(serialized).not.toContain("postgresql://");
    expect(serialized).not.toContain("sk-testkey");
    expect(result.config.dbConfigured).toBe(true);
    expect(result.config.openaiConfigured).toBe(true);
  });

  it("deployment readiness returns presence flags only", () => {
    vi.stubEnv("DATABASE_URL", "postgresql://user:secret@host/db");
    vi.stubEnv("SITE_URL", "https://demo.example.com");

    const readiness = getDeploymentReadiness();
    expect(readiness.dbConfigured).toBe(true);
    expect(readiness.siteUrlConfigured).toBe(true);
    expect(JSON.stringify(readiness)).not.toContain("postgresql://");
  });

  it("demo readonly mode disables mutations in readiness output", () => {
    vi.stubEnv("APP_ENV", "demo_readonly");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "true");

    const readiness = getDeploymentReadiness();
    expect(readiness.demoMutationsEnabled).toBe(false);
    expect(readiness.blockers.some((b) => b.includes("demo_readonly cannot enable"))).toBe(
      true,
    );
  });

  it("demo writable mode requires ENABLE_DEMO_MUTATIONS=true", () => {
    vi.stubEnv("APP_ENV", "demo_writable");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", undefined);

    const readiness = getDeploymentReadiness();
    expect(readiness.demoMutationsEnabled).toBe(false);
    expect(readiness.blockers.some((b) => b.includes("ENABLE_DEMO_MUTATIONS"))).toBe(
      true,
    );
  });

  it("reset enabled requires ENABLE_DEMO_RESET=true and mutations enabled", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_ENV", "demo_writable");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "true");
    vi.stubEnv("ENABLE_DEMO_RESET", "true");

    expect(isDemoResetEnabled()).toBe(true);
    expect(() => assertDemoResetAllowed()).not.toThrow();

    vi.stubEnv("ENABLE_DEMO_RESET", undefined);
    expect(isDemoResetEnabled()).toBe(false);
    expect(() => assertDemoResetAllowed()).toThrow(DemoResetBlockedError);
  });

  it("no raw secrets appear in deployment readiness payload", () => {
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@host/db");
    vi.stubEnv("OPENAI_API_KEY", "sk-abcdefghijklmnop");

    const readiness = getDeploymentReadiness();
    expect(containsSecretLeak(readiness)).toBe(false);
    expect(containsUnsafePii(readiness)).toBe(false);
  });
});

describe("healthz public payload", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("/api/healthz returns safe shape", async () => {
    vi.stubEnv("APP_ENV", "demo_readonly");
    const payload = await buildPublicHealthPayload();
    const staticPayload = buildStaticHealthPayload();

    expect(payload).toMatchObject({
      ok: expect.any(Boolean),
      appEnv: "demo_readonly",
      demoMode: expect.any(Boolean),
      dbConfigured: expect.any(Boolean),
      dbReachable: expect.any(Boolean),
      timestamp: expect.any(String),
      warningsCount: expect.any(Number),
      blockersCount: expect.any(Number),
    });

    expect(staticPayload).toMatchObject({
      ok: true,
      appName: "Athlete Houze",
      routeCount: expect.any(Number),
      demoReadonly: expect.any(Boolean),
      readinessLabels: expect.any(Array),
    });
  });

  it("/api/healthz static payload does not include secrets, DB URL, graph JSON, or contact info", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@host/db");
    vi.stubEnv("OPENAI_API_KEY", "sk-abcdefghijklmnop");

    const staticPayload = buildStaticHealthPayload();
    const serialized = JSON.stringify(staticPayload);

    expect(serialized).not.toContain("postgresql://");
    expect(serialized).not.toContain("sk-abc");
    expect(serialized).not.toContain("@host");
    expect(serialized).not.toMatch(/DATABASE_URL/i);
    expect(serialized).not.toMatch(/"athleteGraph"/i);
    expect(serialized).not.toMatch(/"nodes"\s*:/);
    expect(containsUnsafePii(staticPayload)).toBe(false);

    const allowedKeys = new Set([
      "ok",
      "status",
      "appName",
      "appMode",
      "routeCount",
      "demoReadonly",
      "timestamp",
      "readinessLabels",
      "dbConfigured",
      "dbReachable",
      "warningsCount",
      "blockersCount",
      "releaseSha",
      "legalConfiguration",
      "authenticatedWorkflowReady",
      "launchReady",
      "launchBlockers",
    ]);
    for (const key of Object.keys(staticPayload)) {
      expect(allowedKeys.has(key), `unexpected key: ${key}`).toBe(true);
    }

    expect(
      staticPayload.releaseSha === null ||
        /^[0-9a-f]{40}$/.test(staticPayload.releaseSha),
    ).toBe(true);
  });

  it("/api/healthz DB payload does not include secrets or DB URL", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@host/db");
    vi.stubEnv("OPENAI_API_KEY", "sk-abcdefghijklmnop");

    const payload = await buildPublicHealthPayload();
    const serialized = JSON.stringify(payload);

    expect(serialized).not.toContain("postgresql://");
    expect(serialized).not.toContain("sk-abc");
    expect(serialized).not.toContain("@host");
    expect(containsUnsafePii(payload)).toBe(false);
  });
});

describe("deployment server actions wiring", () => {
  it("deployment smoke action source is thin/read-safe", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/actions/deployment-actions.ts"),
      "utf8",
    );
    expect(source).toContain("runDeploymentSmokeChecks");
    expect(source).not.toMatch(/DATABASE_URL\s*=\s*/);
  });

  it("prepare deployable demo action is guarded", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/actions/deployment-actions.ts"),
      "utf8",
    );
    expect(source).toContain("assertDemoMutationAllowed");
    expect(source).toContain("prepareDemo");
  });
});

describe("deployment scripts", () => {
  it("deployment smoke script does not print secrets", () => {
    const source = readFileSync(
      path.join(process.cwd(), "scripts/deployment-smoke.ts"),
      "utf8",
    );
    expect(source).toContain("redactStringForLogs");
    expect(source).not.toMatch(/console\.log\(.*DATABASE_URL/);
  });

  it("demo smoke script does not require running Next dev server", () => {
    const source = readFileSync(
      path.join(process.cwd(), "scripts/demo-smoke.ts"),
      "utf8",
    );
    expect(source).not.toContain("localhost:3000");
    expect(source).not.toContain("next dev");
    expect(source).toContain("getDemoDashboard");
  });
});

describe("deployment docs safety", () => {
  const docFiles = [
    "DEMO_RUNBOOK.md",
    "DEPLOYMENT_CHECKLIST.md",
    "ENVIRONMENT.md",
    "ROLLBACK_PLAN.md",
    "SAFETY_AND_TRUST_RULES.md",
  ];

  it("docs contain no placeholder mistakes like real DATABASE_URL", () => {
    for (const file of docFiles) {
      const content = readFileSync(path.join(docsDir, file), "utf8");
      expect(content).not.toMatch(/postgresql:\/\/[^\s]*:[^\s]*@/);
      expect(content).not.toMatch(/\bsk-[a-zA-Z0-9]{20,}\b/);
    }
  });

  it("docs avoid guarantee language in operational guides", () => {
    const operationalDocs = [
      "DEPLOYMENT_CHECKLIST.md",
      "ENVIRONMENT.md",
      "ROLLBACK_PLAN.md",
    ];
    for (const file of operationalDocs) {
      const content = readFileSync(path.join(docsDir, file), "utf8").toLowerCase();
      expect(content).not.toMatch(/100% success/);
      expect(content).not.toMatch(/guaranteed scholarship/);
    }
  });
});

describe("deployment dashboard read-only render", () => {
  it("/dashboard/deployment page does not mutate", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/deployment/page.tsx"),
      "utf8",
    );
    expect(source).not.toContain("assertDemoMutationAllowed");
    expect(source).toContain("getDeploymentReadiness");
  });

  it("main dashboard render remains read-only", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/page.tsx"),
      "utf8",
    );
    expect(source).not.toContain("assertDemoMutationAllowed");
    /*
     * Read-only is about writes, not concurrency. The render loads its
     * next-step inputs and permission checks in parallel, so assert the
     * absence of mutation directly rather than banning `Promise.all`.
     */
    expect(source).not.toMatch(/\.(insert|update|delete)\(/);
    expect(source).not.toContain("revalidatePath");
    expect(source).not.toMatch(/generate[A-Za-z]*Action\b/);
  });
});

describe("mutation controls disabled state", () => {
  it("DemoActions shows disabled copy when demo mutations are disabled", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/components/demo/DemoActions.tsx"),
      "utf8",
    );
    expect(source).toContain("DemoMutationNotice");
    expect(source).toContain("mutationsEnabled");
  });

  it("GtmProofActions disables buttons when mutations disabled", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/components/gtm-proof/GtmProofActions.tsx"),
      "utf8",
    );
    expect(source).toContain("!mutationsEnabled");
  });
});

describe("deployment env runtime config", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("local mode allows mutations by default", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("APP_ENV", "local");
    const config = getDeploymentRuntimeConfig();
    expect(config.demoMutationsEnabled).toBe(true);
  });

  it("production blocks demo mutations without explicit flag", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", undefined);
    expect(() => assertDemoMutationAllowed()).toThrow();
  });
});

describe("healthz route file", () => {
  it("route merges static and DB health payloads safely", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/api/healthz/route.ts"),
      "utf8",
    );
    expect(source).toContain("buildStaticHealthPayload");
    expect(source).toContain("buildPublicHealthPayload");
    expect(source).toContain("authenticatedWorkflowReady");
    expect(source).toContain("attachLaunchReadiness");
    expect(source).not.toContain("process.env.DATABASE_URL");
  });
});
