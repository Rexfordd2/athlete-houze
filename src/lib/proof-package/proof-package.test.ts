import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getDeploymentReadiness } from "@/lib/deployment";
import { hasUnsafeGuaranteeLanguage } from "@/lib/demo/types";
import { buildEvidenceFromData } from "@/lib/pitch-deck";
import {
  analyzeExternalRouteContent,
  redactBodySnippet,
  runPublicProofSafetyCheck,
} from "@/lib/proof-package";

const docsDir = path.join(process.cwd(), "docs");
const rootDir = process.cwd();

const BANNED_DOC_PATTERNS = [
  /guaranteed scholarship/i,
  /guaranteed NIL deal/i,
  /guaranteed followers/i,
  /guaranteed offer/i,
  /ncaa approved/i,
  /injury proof/i,
];

const SPRINT_11_DOCS = [
  "EXTERNAL_DEMO_LAUNCH_REPORT.md",
  "FIRST_DEMO_CALL_CHECKLIST.md",
  "EXTERNAL_DEMO_ENV_VARS.md",
  "LAUNCH_QA_RESULTS_TEMPLATE.md",
  "SECRET_ROTATION_NOTICE.md",
];

function docLineIsBannedAffirmatively(line: string): boolean {
  const trimmed = line.trim();
  if (
    trimmed.includes("Do not") ||
    trimmed.includes("no ") ||
    trimmed.includes("| no |") ||
    trimmed.includes("Banned") ||
    trimmed.startsWith("| guaranteed")
  ) {
    return false;
  }
  return BANNED_DOC_PATTERNS.some((pattern) => pattern.test(line));
}

describe("Sprint 11 · secret hygiene", () => {
  it("env examples contain placeholders only", () => {
    for (const file of [".env.example", ".env.demo.example"]) {
      const content = readFileSync(path.join(rootDir, file), "utf8");
      expect(content).toContain("USER:PASSWORD@HOST");
      expect(content).not.toMatch(/postgresql:\/\/[^\s]*@(ep-|neondb|neon\.tech)/i);
      expect(content).not.toMatch(/\bsk-[a-zA-Z0-9]{20,}\b/);
    }
  });

  it("docs contain no real DATABASE_URL values", () => {
    for (const file of SPRINT_11_DOCS) {
      const content = readFileSync(path.join(docsDir, file), "utf8");
      expect(content).not.toMatch(/postgresql:\/\/[^\s]*:[^\s]*@/);
    }
  });

  it("docs contain no obvious API keys/secrets", () => {
    for (const file of SPRINT_11_DOCS) {
      const content = readFileSync(path.join(docsDir, file), "utf8");
      expect(content).not.toMatch(/\bsk-[a-zA-Z0-9]{20,}\b/);
      expect(content).not.toMatch(/Bearer\s+[a-zA-Z0-9._-]{20,}/);
    }
  });

  it("SECRET_ROTATION_NOTICE exists when historical secret exposure is referenced", () => {
    const example = readFileSync(path.join(rootDir, ".env.example"), "utf8");
    expect(example).toContain("SECRET_ROTATION_NOTICE");
    expect(readFileSync(path.join(docsDir, "SECRET_ROTATION_NOTICE.md"), "utf8")).toMatch(
      /rotate the database credential/i,
    );
  });
});

describe("Sprint 11 · external demo QA", () => {
  it("external-demo-qa refuses to silently pass without SITE_URL", () => {
    const source = readFileSync(
      path.join(rootDir, "scripts/external-demo-qa.ts"),
      "utf8",
    );
    expect(source).toContain("SITE_URL is not configured");
    expect(source).toMatch(/if \(!siteUrl\)[\s\S]*process\.exit\(1\)/);
  });

  it("external-demo-qa redacts route bodies and does not print full HTML", () => {
    const source = readFileSync(
      path.join(rootDir, "scripts/external-demo-qa.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/console\.log\(.*body\)/);
    expect(source).toContain("redactStringForLogs");
    const html = "<html>" + "x".repeat(5000) + "</html>";
    const snippet = redactBodySnippet(html);
    expect(snippet.length).toBeLessThan(200);
  });

  it("external-demo-qa flags banned claims", () => {
    const body = "<html>We offer guaranteed scholarship to all athletes</html>";
    const result = analyzeExternalRouteContent("/demo", 200, body);
    expect(result.passed).toBe(false);
    expect(result.blockers.some((b) => b.includes("guarantee"))).toBe(true);
  });

  it("external-demo-qa flags secret-looking strings", () => {
    const body = '{"DATABASE_URL":"postgresql://user:secret@host/db"}';
    const result = analyzeExternalRouteContent("/dashboard", 200, body);
    expect(result.passed).toBe(false);
    expect(result.blockers.length).toBeGreaterThan(0);
  });

  it("external-demo-qa requires /demo deck thesis", () => {
    const bad = analyzeExternalRouteContent("/demo", 200, "<html>Demo page</html>");
    expect(bad.passed).toBe(false);
    const good = analyzeExternalRouteContent(
      "/demo",
      200,
      "<html>The AI Growth Staff for the Modern Athlete Momentum, not magic</html>",
    );
    expect(good.passed).toBe(true);
  });

  it("external-demo-qa requires /investors safety labeling", () => {
    const unlabeled = analyzeExternalRouteContent(
      "/investors",
      200,
      "<html>demo-seeded pilot cohort walkthrough only</html>",
    );
    expect(unlabeled.passed).toBe(false);

    const labeled = analyzeExternalRouteContent(
      "/investors",
      200,
      `<html>No invented revenue Demo Walkthrough Data (Not Real Traction) not yet proven</html>`,
    );
    expect(labeled.passed).toBe(true);
  });

  it("external-demo-qa treats legacy /investor-package redirect as safe", () => {
    const redirected = analyzeExternalRouteContent("/investor-package", 308, "");
    expect(redirected.passed).toBe(true);
    expect(redirected.warnings.some((w) => w.includes("/investors"))).toBe(true);
  });

  it("external-demo-qa includes recruiting board builder routes", () => {
    const qaSource = readFileSync(
      path.join(rootDir, "scripts/external-demo-qa.ts"),
      "utf8",
    );
    const moduleSource = readFileSync(
      path.join(rootDir, "src/lib/proof-package/recruiting-board-external-qa.ts"),
      "utf8",
    );

    expect(qaSource).toContain("runRecruitingBoardExternalQa");
    expect(moduleSource).toContain("/dashboard/recruiting-board");
    expect(moduleSource).toContain("/dashboard/recruiting-board/board");
    expect(moduleSource).toContain("/dashboard/recruiting-board/drafts");
    expect(moduleSource).toContain("/dashboard/recruiting-board/plan");
    expect(moduleSource).toContain("/api/recruiting-board/dev-seed");
    expect(moduleSource).toContain("runRecruitingEngineModeSafetyQa");
    expect(moduleSource).toContain("runLiveRecruitingEngineExternalQa");
    expect(moduleSource).toContain("LIVE_RECRUITING_ENGINE_QA");
  });

  it("recruiting board external QA covers engine mode safety and skips live by default", async () => {
    const {
      runLiveRecruitingEngineExternalQa,
      runRecruitingEngineModeSafetyQa,
    } = await import("@/lib/proof-package/recruiting-board-external-qa");

    const modeResults = runRecruitingEngineModeSafetyQa();
    expect(modeResults.every((result) => result.passed)).toBe(true);
    expect(
      modeResults.some((result) => result.path.includes("external-missing-url")),
    ).toBe(true);
    expect(
      modeResults.some((result) =>
        result.path.includes("production-local-blocked"),
      ),
    ).toBe(true);

    const liveSkipped = await runLiveRecruitingEngineExternalQa({
      enabled: false,
    });
    expect(liveSkipped).toHaveLength(1);
    expect(liveSkipped[0]?.passed).toBe(true);
    expect(liveSkipped[0]?.warnings[0]).toMatch(/LIVE_RECRUITING_ENGINE_QA/i);

    const liveMissingCreds = await runLiveRecruitingEngineExternalQa({
      enabled: true,
      serviceUrl: null,
      serviceToken: null,
    });
    expect(liveMissingCreds[0]?.passed).toBe(false);
  });

  it("recruiting board external QA flags banned technical and outreach language", async () => {
    const {
      analyzeRecruitingBoardRouteContent,
      checkRecruitingBoardBannedUiLanguage,
      checkRecruitingBoardOutreachLinks,
    } = await import("@/lib/proof-package/recruiting-board-external-qa");

    const safeBody = `<html><body class="overflow-x-hidden">
      <p>${"You control every message. We never send email or texts for you."}</p>
      <p>Open each source link in a new tab. Confirm it is the real team or school page before outreach.</p>
      <p>Drafts are for copy and edit only — not auto-sent.</p>
      <p>This board shows possible paths. It does not promise offers, scholarships, or replies.</p>
      <h1>Recruiting Board Builder</h1>
      <p>Answer a few questions. We build your weekly target board behind the scenes.</p>
      <nav aria-label="Recruiting board sections"></nav>
    </body></html>`;

    const safe = analyzeRecruitingBoardRouteContent(
      "/dashboard/recruiting-board",
      200,
      safeBody,
      { expectEmptyState: true, expectSafetyBanner: true },
    );
    expect(safe.passed).toBe(true);

    expect(
      checkRecruitingBoardBannedUiLanguage(
        "/dashboard/recruiting-board",
        "<html>python run.py --build-weekly-package</html>",
      ).length,
    ).toBeGreaterThan(0);
    expect(
      checkRecruitingBoardOutreachLinks(
        "/dashboard/recruiting-board/board",
        '<html><a href="mailto:coach@school.edu">Email</a></html>',
      ).length,
    ).toBeGreaterThan(0);
    expect(
      analyzeRecruitingBoardRouteContent(
        "/dashboard/recruiting-board/drafts",
        200,
        '<html><body class="overflow-x-hidden"><button>Send email now</button></body></html>',
      ).blockers.some((blocker) => blocker.includes("outreach")),
    ).toBe(true);
  });

  it("recruiting board external QA detects hydration failure markers", async () => {
    const { checkRecruitingBoardHydrationSignals } = await import(
      "@/lib/proof-package/recruiting-board-external-qa"
    );
    expect(
      checkRecruitingBoardHydrationSignals(
        "/dashboard/recruiting-board",
        "<html>Hydration failed because the server HTML did not match.</html>",
      ).length,
    ).toBeGreaterThan(0);
  });
});

describe("Sprint 11 · launch check", () => {
  it("launch check skips external QA safely if SITE_URL missing", () => {
    const source = readFileSync(
      path.join(rootDir, "scripts/final-launch-check.ts"),
      "utf8",
    );
    expect(source).toContain("SITE_URL not configured");
    expect(source).toContain('"skip"');
    expect(source).toContain("typecheck");
    expect(source).toContain("predeploy:check");
  });

  it("launch check includes all required local gates", () => {
    const source = readFileSync(
      path.join(rootDir, "scripts/final-launch-check.ts"),
      "utf8",
    );
    for (const gate of ["typecheck", "lint", "test", "build", "demo:smoke", "predeploy:check"]) {
      expect(source).toContain(gate);
    }
    expect(source).toContain("shell: process.platform === \"win32\"");
  });
});

describe("Sprint 11 · headers and robots", () => {
  it("noindex headers configured for /demo", () => {
    const config = readFileSync(path.join(rootDir, "next.config.ts"), "utf8");
    expect(config).toContain('source: "/demo"');
    expect(config).toContain('source: "/ecosystem-demo"');
    expect(config).toContain("X-Robots-Tag");
    expect(config).toContain("noindex, nofollow");
  });

  it("noindex headers configured for /investors and legacy /investor-package", () => {
    const config = readFileSync(path.join(rootDir, "next.config.ts"), "utf8");
    expect(config).toContain('source: "/investors"');
    expect(config).toContain('source: "/investor-package"');
    expect(config).toContain('destination: "/investors"');
  });

  it("noindex headers configured for dashboard routes", () => {
    const config = readFileSync(path.join(rootDir, "next.config.ts"), "utf8");
    expect(config).toContain('source: "/dashboard/:path*"');
    const robots = readFileSync(path.join(rootDir, "src/app/robots.ts"), "utf8");
    expect(robots).toContain("/dashboard/");
    expect(robots).toContain("/founder/");
    expect(robots).toContain("/ecosystem-demo");
  });

  it("/api/healthz remains accessible and safe", () => {
    const config = readFileSync(path.join(rootDir, "next.config.ts"), "utf8");
    expect(config).not.toContain("/api/healthz");
    const route = readFileSync(
      path.join(rootDir, "src/app/api/healthz/route.ts"),
      "utf8",
    );
    expect(route).toContain("buildPublicHealthPayload");
  });
});

describe("Sprint 11 · runPublicProofSafetyCheck", () => {
  it("passes with safe demo data", () => {
    const result = runPublicProofSafetyCheck();
    expect(result.status).toBe("pass");
    expect(result.blockers).toHaveLength(0);
  });

  it("fails if demo data appears in currentProof", () => {
    const evidence = buildEvidenceFromData(
      {
        cohort: {
          id: "c1",
          cohortKey: "founding-athlete-demo",
          name: "Demo Cohort",
          description: "Demo",
          status: "active",
          targetAthleteCount: 10,
          enrolledAthleteCount: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        counts: { enrolledAthletes: 1, activeEvents: 0, foundingPackages: 0, sponsorReadinessRecords: 0 },
        assessmentEvents: [],
        registrations: [{ id: "r1", eventId: "e1", athleteId: "a1", prospectName: null, sport: null, graduationYear: null, status: "registered", source: "demo-seed", createdAt: new Date().toISOString() }],
        foundingPackages: [],
        sponsorReadinessRecords: [],
        latestMetrics: null,
        conversionFunnel: { interested: 0, registered: 1, attended: 0, assessmentCompleted: 0, passportPublished: 0, shareLinkCreated: 0, sponsorReady: 0, packageActiveOrCompleted: 0 },
        missingProofItems: [],
        investorProofSummary: { headline: "", wedgeStage: "", proofHighlights: [], revenueNote: "", pipelineNote: "" },
      } as never,
      null,
    );
    expect(evidence.currentProof.some((p) => /demo/i.test(p))).toBe(false);
    expect(evidence.demoWalkthroughData?.length).toBeGreaterThan(0);
  });

  it("fails on banned claims", () => {
    const body = "guaranteed scholarship for every athlete";
    expect(hasUnsafeGuaranteeLanguage(body)).toBe(true);
    const result = analyzeExternalRouteContent("/demo", 200, body);
    expect(result.passed).toBe(false);
  });

  it("does not expose secrets/PII", () => {
    const result = runPublicProofSafetyCheck();
    const serialized = JSON.stringify(result);
    expect(serialized).not.toMatch(/postgresql:\/\//);
    expect(serialized).not.toMatch(/\bsk-[a-zA-Z0-9]{10,}\b/);
  });
});

describe("Sprint 11 · deployment readiness finalization", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("demo_readonly mode with mutations disabled is safe", () => {
    vi.stubEnv("APP_ENV", "demo_readonly");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "false");
    vi.stubEnv("ENABLE_DEMO_RESET", "false");
    vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "true");
    vi.stubEnv("SITE_URL", "https://demo.example.com");

    const readiness = getDeploymentReadiness();
    expect(readiness.safeDemoMode).toBe(true);
    expect(readiness.demoMutationsEnabled).toBe(false);
    expect(readiness.blockers.some((b) => b.includes("mutations"))).toBe(false);
  });

  it("demo_readonly mode with mutations enabled is blocked", () => {
    vi.stubEnv("APP_ENV", "demo_readonly");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "true");

    const readiness = getDeploymentReadiness();
    expect(readiness.blockers.some((b) => b.includes("demo_readonly cannot enable"))).toBe(
      true,
    );
  });

  it("reset enabled outside local is blocked", () => {
    vi.stubEnv("APP_ENV", "demo_writable");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "true");
    vi.stubEnv("ENABLE_DEMO_RESET", "true");

    const readiness = getDeploymentReadiness();
    expect(readiness.blockers.some((b) => b.includes("Demo reset is enabled"))).toBe(true);
  });

  it("readiness payload exposes presence flags only", () => {
    vi.stubEnv("DATABASE_URL", "postgresql://user:secret@host/db");
    vi.stubEnv("SITE_URL", "https://demo.example.com");

    const readiness = getDeploymentReadiness();
    expect(readiness.externalQaConfigured).toBe(true);
    const serialized = JSON.stringify(readiness);
    expect(serialized).not.toContain("postgresql://");
    expect(serialized).not.toContain("@host");
  });
});

describe("Sprint 11 · docs safety", () => {
  it("new docs avoid banned claims", () => {
    for (const file of SPRINT_11_DOCS) {
      const content = readFileSync(path.join(docsDir, file), "utf8");
      for (const line of content.split("\n")) {
        expect(docLineIsBannedAffirmatively(line)).toBe(false);
      }
    }
  });

  it("new docs use placeholders only", () => {
    for (const file of SPRINT_11_DOCS) {
      const content = readFileSync(path.join(docsDir, file), "utf8");
      expect(content).not.toMatch(/postgresql:\/\/[^\s]*:[^\s]*@/);
      expect(content).not.toMatch(/@[a-z0-9.-]+\.(com|org|net)/i);
    }
  });

  it("launch report template has go/no-go section", () => {
    const report = readFileSync(
      path.join(docsDir, "EXTERNAL_DEMO_LAUNCH_REPORT.md"),
      "utf8",
    );
    expect(report).toMatch(/go\s*\/\s*no-go|GO|NO-GO/i);
    const template = readFileSync(
      path.join(docsDir, "LAUNCH_QA_RESULTS_TEMPLATE.md"),
      "utf8",
    );
    expect(template).toContain("go / no-go");
  });
});

describe("Sprint 11 · regression gates", () => {
  it("Sprint 4A action completion module exists", () => {
    expect(() =>
      readFileSync(path.join(rootDir, "src/lib/autopilot/complete-action.ts"), "utf8"),
    ).not.toThrow();
  });

  it("Sprint 4B orchestration module exists", () => {
    const source = readFileSync(
      path.join(rootDir, "src/lib/orchestration/index.ts"),
      "utf8",
    );
    expect(source.length).toBeGreaterThan(0);
  });

  it("Sprint 5 Passport sharing safety module exists", () => {
    const source = readFileSync(
      path.join(rootDir, "src/lib/passport/index.ts"),
      "utf8",
    );
    expect(source).toContain("passport");
  });

  it("Sprint 6 Pilot Proof idempotency tests exist", () => {
    const source = readFileSync(
      path.join(rootDir, "src/lib/pilot-proof/pilot-proof.test.ts"),
      "utf8",
    );
    expect(source).toContain("idempot");
  });

  it("Sprint 7 GTM Proof idempotency tests exist", () => {
    const source = readFileSync(
      path.join(rootDir, "src/lib/gtm-proof/gtm-proof.test.ts"),
      "utf8",
    );
    expect(source).toContain("idempot");
  });

  it("Sprint 8 Demo readiness tests exist", () => {
    const source = readFileSync(
      path.join(rootDir, "src/lib/demo/demo.test.ts"),
      "utf8",
    );
    expect(source).toContain("readiness");
  });

  it("Sprint 9 Deployment readiness tests exist", () => {
    const source = readFileSync(
      path.join(rootDir, "src/lib/deployment/deployment.test.ts"),
      "utf8",
    );
    expect(source).toContain("getDeploymentReadiness");
  });

  it("Sprint 10 Investor proof safety tests exist", () => {
    const source = readFileSync(
      path.join(rootDir, "src/lib/pitch-deck/pitch-deck.test.ts"),
      "utf8",
    );
    expect(source).toContain("getInvestorProofSummary");
  });

  it("Sprint 11.1 Ecosystem mockup tests exist", () => {
    const source = readFileSync(
      path.join(rootDir, "src/lib/ecosystem/ecosystem.test.ts"),
      "utf8",
    );
    expect(source).toContain("Sprint 11.1");
    expect(source).toContain("ecosystem-demo");
  });
});
