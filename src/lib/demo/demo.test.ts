import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computeDemoReadinessScore,
  buildReadinessSummary,
} from "./compute-demo-readiness";
import { getDemoRouteMap } from "./demo-route-map";
import {
  getDemoScript,
  validateDemoScriptsHaveNoGuarantees,
} from "./get-demo-script";
import {
  containsUnsafePii,
  hasUnsafeGuaranteeLanguage,
  InvalidResetConfirmationError,
} from "./types";

const migration0011Path = path.join(
  process.cwd(),
  "src/db/migrations/0011_sprint8_demo_readiness.sql",
);
const migration0012Path = path.join(
  process.cwd(),
  "src/db/migrations/0012_sprint8_1_demo_readiness_hardening.sql",
);

function chainSelectRows(rows: unknown[]) {
  return {
    from: vi.fn().mockReturnValue({
      where: vi.fn().mockImplementation(() => ({
        limit: vi.fn().mockResolvedValue(rows),
        orderBy: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue(rows),
        }),
        then: (resolve: (v: unknown) => void) => resolve(rows),
      })),
      orderBy: vi.fn().mockReturnValue({
        limit: vi.fn().mockResolvedValue(rows),
      }),
    }),
  };
}

describe("0011_sprint8_demo_readiness migration", () => {
  it("creates demo tables with unique indexes", () => {
    const sql = readFileSync(migration0011Path, "utf8");
    expect(sql).toContain("demo_sessions");
    expect(sql).toContain("demo_walkthrough_steps");
    expect(sql).toContain("demo_readiness_checks");
    expect(sql).toContain("demo_feedback_notes");
    expect(sql).toContain(
      'CONSTRAINT "demo_sessions_session_key_unique" UNIQUE("session_key")',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "demo_walkthrough_steps_session_step_key_unique"',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "demo_walkthrough_steps_session_step_order_unique"',
    );
    expect(sql).toContain(
      'CREATE UNIQUE INDEX "demo_readiness_checks_session_check_key_unique"',
    );
    expect(sql).not.toMatch(/ON CONFLICT/i);
  });
});

describe("demo schema exports", () => {
  it("exports demo tables from schema index", async () => {
    const schema = await import("@/db/schema");
    expect(schema.demoSessions).toBeDefined();
    expect(schema.demoWalkthroughSteps).toBeDefined();
    expect(schema.demoReadinessChecks).toBeDefined();
    expect(schema.demoFeedbackNotes).toBeDefined();
  });

  it("session_key is unique in schema", async () => {
    const { demoSessions } = await import("@/db/schema/demo");
    expect(demoSessions.sessionKey.notNull).toBe(true);
    expect(demoSessions.sessionKey.isUnique).toBe(true);
  });
});

describe("createDemoSession idempotency", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is idempotent by sessionKey", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { createDemoSession } = await import("./create-demo-session");

    const existing = {
      id: "session-1",
      sessionKey: "founder-demo-main",
      title: "Existing",
      audience: "general" as const,
      status: "draft" as const,
      demoAthleteId: "00000000-0000-4000-8000-000000000001",
      activeStepKey: null,
      readinessScore: 0,
      readinessBreakdown: {},
      notes: null,
      metadata: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });

    const mockDb = {
      select: vi.fn().mockReturnValue(chainSelectRows([existing])),
      update,
      insert: vi.fn(),
    };

    const result = await createDemoSession(mockDb as never, {
      sessionKey: "founder-demo-main",
    });

    expect(result.created).toBe(false);
    expect(result.updated).toBe(true);
    expect(result.sessionId).toBe("session-1");
    expect(update).toHaveBeenCalled();
  });
});

describe("seedDemoWalkthrough idempotency", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("creates steps without duplicates", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { seedDemoWalkthrough } = await import("./seed-demo-walkthrough");
    const routeMap = getDemoRouteMap();

    const insert = vi.fn().mockReturnValue({
      values: vi.fn().mockResolvedValue(undefined),
    });
    const update = vi.fn().mockReturnValue({
      set: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(undefined),
      }),
    });

    const mockDb = {
      select: vi.fn().mockReturnValue(chainSelectRows([])),
      insert,
      update,
    };

    const result = await seedDemoWalkthrough(mockDb as never, {
      sessionId: "session-1",
    });

    expect(result.stepCount).toBe(routeMap.length);
    expect(result.created).toBe(routeMap.length);
    expect(insert).toHaveBeenCalledTimes(routeMap.length);
  });
});

describe("runDemoReadinessChecks", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("returns pass/warning/fail statuses deterministically", () => {
    const checks = [
      {
        checkKey: "a",
        category: "data" as const,
        title: "A",
        status: "pass" as const,
        details: null,
        routePath: null,
      },
      {
        checkKey: "b",
        category: "data" as const,
        title: "B",
        status: "fail" as const,
        details: null,
        routePath: null,
      },
    ];
    const { score } = computeDemoReadinessScore(checks);
    expect(score).toBe(50);

    const same = computeDemoReadinessScore(checks);
    expect(same.score).toBe(score);
  });

  it("missing demo data creates warnings not fake passes", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { runDemoReadinessChecks } = await import("./run-demo-readiness-checks");

    const mockDb = {
      select: vi.fn().mockReturnValue(chainSelectRows([])),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue(undefined),
        }),
      }),
      insert: vi.fn().mockResolvedValue(undefined),
    };

    const result = await runDemoReadinessChecks(mockDb as never, {
      sessionId: "missing",
    });

    expect(result.overallReadinessScore).toBe(0);
    expect(result.blockingFailures).toContain("Demo session not found");
  });
});

describe("getDemoDashboard safe payload", () => {
  it("route map includes required routes", () => {
    const routes = getDemoRouteMap().map((s) => s.routePath);
    expect(routes).toContain("/dashboard");
    expect(routes).toContain("/dashboard/passport");
    expect(routes).toContain("/dashboard/pilot-proof");
    expect(routes).toContain("/dashboard/gtm-proof");
    expect(routes).toContain("/passport/share/[token]");
    expect(routes).toContain("/dev/health");
  });

  it("detects unsafe PII patterns", () => {
    expect(containsUnsafePii("contact@example.com")).toBe(true);
    expect(containsUnsafePii("555-123-4567")).toBe(true);
    expect(containsUnsafePii({ displayName: "Jaylen Carter" })).toBe(false);
  });
});

describe("static walkthrough", () => {
  it("8-minute flow is public-safe without DB routes", async () => {
    const { getStaticWalkthroughRoutes } = await import(
      "./static-walkthrough-data"
    );
    const routes = getStaticWalkthroughRoutes("8min");
    expect(routes.length).toBeGreaterThanOrEqual(3);
    expect(routes.every((r) => !r.requiresDb)).toBe(true);
    expect(routes.map((r) => r.routePath)).toContain("/demo");
    expect(routes.map((r) => r.routePath)).toContain("/investors");
  });

  it("walkthrough page is static and read-only", () => {
    const pageSource = readFileSync(
      path.join(process.cwd(), "src/app/demo/walkthrough/page.tsx"),
      "utf8",
    );
    expect(pageSource).toContain('dynamic = "force-static"');
    expect(pageSource).not.toContain("getDemoDashboard");
    expect(pageSource).not.toContain("prepareDemo");
  });

  it("static walkthrough scripts pass guarantee safety", async () => {
    const { SAFETY_REMINDERS, COMMON_OBJECTIONS } = await import(
      "./static-walkthrough-data"
    );
    const text = [
      ...SAFETY_REMINDERS,
      ...COMMON_OBJECTIONS.flatMap((o) => [o.objection, o.response]),
    ].join(" ");
    expect(hasUnsafeGuaranteeLanguage(text)).toBe(false);
  });
});

describe("demo script", () => {
  it("parent, sponsor, and investor scripts exist", () => {
    expect(getDemoScript("parent").opening).toContain("athlete");
    expect(getDemoScript("sponsor").opening).toContain("safer");
    expect(getDemoScript("investor").opening).toContain("wedge");
  });

  it("has no guarantee language", () => {
    const violations = validateDemoScriptsHaveNoGuarantees();
    expect(violations).toEqual([]);
    expect(hasUnsafeGuaranteeLanguage("guaranteed scholarship")).toBe(true);
    expect(hasUnsafeGuaranteeLanguage("no outcome guarantees")).toBe(false);
  });
});

describe("resetDemoData", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("requires exact confirmation", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("ENABLE_DEMO_RESET", "true");
    const { resetDemoData } = await import("./reset-demo-data");
    await expect(
      resetDemoData({} as never, { confirm: "wrong" }),
    ).rejects.toThrow(InvalidResetConfirmationError);
  });
});

describe("dashboard read-only", () => {
  it("demo page render does not mutate", () => {
    const pageSource = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/demo/page.tsx"),
      "utf8",
    );
    expect(pageSource).toContain("getDemoDashboard");
    expect(pageSource).not.toContain("prepareDemo");
    expect(pageSource).not.toContain("resetDemoData");
    expect(pageSource).not.toContain("seedDemo");
  });

  it("main dashboard render does not prepare/reset demo automatically", () => {
    const pageSource = readFileSync(
      path.join(process.cwd(), "src/app/dashboard/page.tsx"),
      "utf8",
    );
    expect(pageSource).not.toContain("getDemoReadinessSummary");
    expect(pageSource).not.toContain("prepareDemo");
    expect(pageSource).not.toContain("resetDemoData");
  });
});

describe("demo mutation guards", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("blocks demo actions in production unless ENABLE_DEMO_MUTATIONS=true", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "");
    const { createDemoSession } = await import("./create-demo-session");
    await expect(createDemoSession({} as never)).rejects.toThrow(
      "Demo mutations are disabled",
    );
  });
});

describe("regression — prior sprints still wired", () => {
  it("Sprint 4A action completion exists", async () => {
    const mod = await import("@/lib/autopilot/complete-action");
    expect(mod.completeAutopilotAction).toBeDefined();
  });

  it("Sprint 4B orchestration exists", async () => {
    const mod = await import("@/lib/orchestration/run-houze-gm-orchestration");
    expect(mod.runHouzeGmOrchestration).toBeDefined();
  });

  it("Sprint 5 passport sharing safety exists", async () => {
    const mod = await import("@/lib/passport/get-passport-by-share-token");
    expect(mod.getPassportByShareToken).toBeDefined();
  });

  it("Sprint 6 pilot proof registration idempotency exists", async () => {
    const mod = await import("@/lib/pilot-proof/register-athlete-for-assessment-event");
    expect(mod.registerAthleteForAssessmentEvent).toBeDefined();
  });

  it("Sprint 7 GTM proof idempotency exists", async () => {
    const mod = await import("@/lib/gtm-proof/create-gtm-contact");
    expect(mod.createGtmContact).toBeDefined();
  });
});

describe("computeDemoReadinessScore", () => {
  it("builds summary from checks", () => {
    const summary = buildReadinessSummary([
      {
        checkKey: "f1",
        category: "data",
        title: "Fail one",
        status: "fail",
        details: "Fix this",
        routePath: null,
      },
      {
        checkKey: "w1",
        category: "route",
        title: "Warn one",
        status: "warning",
        details: null,
        routePath: "/dashboard",
      },
    ]);
    expect(summary.blockingFailures).toEqual(["Fail one"]);
    expect(summary.warnings).toEqual(["Warn one"]);
    expect(summary.nextFixes.length).toBeGreaterThan(0);
  });
});

describe("0012_sprint8_1_demo_readiness_hardening migration", () => {
  it("backfills orphans and sets session_id NOT NULL", () => {
    const sql = readFileSync(migration0012Path, "utf8");
    expect(sql).toContain("founder-demo-main");
    expect(sql).toContain('ALTER COLUMN "session_id" SET NOT NULL');
    expect(sql).toContain("demo_readiness_checks");
    expect(sql).toContain("demo_feedback_notes");
    expect(sql).not.toMatch(/ON CONFLICT/i);
  });
});

describe("demo schema session scoping", () => {
  it("demo_readiness_checks.session_id is NOT NULL", async () => {
    const { demoReadinessChecks, demoFeedbackNotes } = await import(
      "@/db/schema/demo"
    );
    expect(demoReadinessChecks.sessionId.notNull).toBe(true);
    expect(demoFeedbackNotes.sessionId.notNull).toBe(true);
  });
});

describe("sanitizeDemoFeedbackNote", () => {
  it("redacts email addresses", async () => {
    const { sanitizeDemoFeedbackNote } = await import("./sanitize-demo-feedback");
    const result = sanitizeDemoFeedbackNote(
      "Parent loved it — reach them at parent@example.com",
    );
    expect(result.sanitized).toContain("[redacted-email]");
    expect(result.sanitized).not.toContain("parent@example.com");
    expect(result.rejected).toBe(false);
  });

  it("redacts phone numbers", async () => {
    const { sanitizeDemoFeedbackNote } = await import("./sanitize-demo-feedback");
    const result = sanitizeDemoFeedbackNote("Call back at 714-555-0101");
    expect(result.sanitized).toContain("[redacted-phone]");
    expect(result.sanitized).not.toMatch(/555-0101/);
  });

  it("redacts database URLs", async () => {
    const { sanitizeDemoFeedbackNote } = await import("./sanitize-demo-feedback");
    const result = sanitizeDemoFeedbackNote(
      "Leaked DATABASE_URL=postgres://user:pass@host/db",
    );
    expect(result.sanitized).toContain("[redacted-url]");
    expect(result.sanitized).not.toContain("postgres://");
  });

  it("redacts API-key-like text", async () => {
    const { sanitizeDemoFeedbackNote } = await import("./sanitize-demo-feedback");
    const result = sanitizeDemoFeedbackNote("Used sk-1234567890abcdef token");
    expect(result.sanitized).toContain("[redacted-secret]");
    expect(result.sanitized).not.toContain("sk-1234567890abcdef");
  });

  it("keeps safe feedback readable", async () => {
    const { sanitizeDemoFeedbackNote } = await import("./sanitize-demo-feedback");
    const result = sanitizeDemoFeedbackNote(
      "Parent liked the passport wedge and wants a follow-up demo.",
    );
    expect(result.sanitized).toBe(
      "Parent liked the passport wedge and wants a follow-up demo.",
    );
    expect(result.redacted).toBe(false);
  });

  it("rejects notes that are mostly secret content", async () => {
    const { sanitizeDemoFeedbackNote } = await import("./sanitize-demo-feedback");
    const result = sanitizeDemoFeedbackNote("secret@example.com");
    expect(result.rejected).toBe(true);
  });
});

describe("verifyDemoMutationGuardWiring", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  // Dynamic import + source scan is regularly 6–9s on Windows under suite load.
  it(
    "passes when guard blocks production and demo actions exist",
    async () => {
      vi.stubEnv("NODE_ENV", "development");
      const { verifyDemoMutationGuardWiring } = await import(
        "./verify-demo-guard-wiring"
      );
      const result = await verifyDemoMutationGuardWiring();
      expect(result.pass).toBe(true);
    },
    20_000,
  );

  it("blocks assertDemoMutationAllowed in production without ENABLE_DEMO_MUTATIONS", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ENABLE_DEMO_MUTATIONS", "");
    vi.resetModules();
    const guards = await import("@/lib/dev/mvp-guards");
    expect(guards.isDemoMutationAllowed()).toBe(false);
    expect(() => guards.assertDemoMutationAllowed()).toThrow("disabled");
  });
});

describe("runDemoReadinessChecks guard check", () => {
  it("uses verifyDemoMutationGuardWiring instead of brittle function.length check", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/demo/run-demo-readiness-checks.ts"),
      "utf8",
    );
    expect(source).toContain("verifyDemoMutationGuardWiring");
    expect(source).not.toContain("assertDemoMutationAllowed.length");
  });
});

describe("recordDemoFeedback privacy and session rules", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("rejects blank feedback", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { recordDemoFeedback } = await import("./record-demo-feedback");
    const { BlankDemoFeedbackError } = await import("./types");
    await expect(
      recordDemoFeedback({} as never, { note: "   " }),
    ).rejects.toThrow(BlankDemoFeedbackError);
  });

  it("requires a valid demo session", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { recordDemoFeedback } = await import("./record-demo-feedback");
    const { DemoSessionRequiredError } = await import("./types");

    const mockDb = {
      select: vi.fn().mockReturnValue(chainSelectRows([])),
    };

    await expect(
      recordDemoFeedback(mockDb as never, { note: "Good demo flow" }),
    ).rejects.toThrow(DemoSessionRequiredError);
  });

  it("stores redacted email before write", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const { recordDemoFeedback } = await import("./record-demo-feedback");

    const session = { id: "session-1" };
    const values = vi.fn().mockReturnValue({
      returning: vi.fn().mockImplementation(async () => [
        {
          id: "note-1",
          sessionId: "session-1",
          audience: "parent",
          sentiment: "positive",
          note: "Contact [redacted-email] later",
          followUpNeeded: false,
          metadata: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]),
    });

    const mockDb = {
      select: vi.fn().mockReturnValue(chainSelectRows([session])),
      insert: vi.fn().mockReturnValue({ values }),
    };

    const result = await recordDemoFeedback(mockDb as never, {
      note: "Contact parent@example.com later",
    });

    expect(result.feedback.note).toContain("[redacted-email]");
    expect(result.feedback.note).not.toContain("parent@example.com");
    expect(values.mock.calls[0]?.[0]?.note).toContain("[redacted-email]");
    expect(values.mock.calls[0]?.[0]?.note).not.toContain("parent@example.com");
  });
});

describe("DemoFeedbackNotes component safety", () => {
  it("uses sanitized display helper", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/components/demo/DemoFeedbackNotes.tsx"),
      "utf8",
    );
    expect(source).toContain("displayNote");
    expect(source).toContain("sanitizeDemoFeedbackNote");
    expect(source).not.toMatch(/\{note\.note\}/);
  });
});

describe("demo actions guard", () => {
  it("demo-actions uses assertDemoMutationAllowed", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/actions/demo-actions.ts"),
      "utf8",
    );
    expect(source).toContain("assertDemoMutationAllowed");
    expect(source).toContain("prepareDemoAction");
    expect(source).toContain("resetDemoDataAction");
  });
});
