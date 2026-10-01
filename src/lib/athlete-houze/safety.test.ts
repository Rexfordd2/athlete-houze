import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { containsUnsafePii } from "@/lib/demo/types";
import {
  ATHLETE_TYPES,
  BANNED_CLAIMS,
  CRM_METRICS,
  CRM_SEGMENTS,
  DEMO_ATHLETE_PASSPORT,
  DEMO_RECRUITER_TARGETS,
  ECOSYSTEM_MODULES,
  HERO_COPY,
  JOURNEY_STEPS,
  NOT_YET_PROVEN_LABEL,
  STATIC_INVESTOR_PROOF,
  STAKEHOLDERS,
  STATIC_MVP_ROUTE_PATHS,
  TIMELINE_BUCKETS,
  USE_CASE_MATRIX,
  containsBannedClaim,
  redactUnsafeDemoText,
  scanTextForBannedClaims,
} from "@/lib/athlete-houze";
import { buildStaticHealthPayload } from "@/lib/athlete-houze/health";
import type { ModulePhase } from "@/lib/athlete-houze/types";

const rootDir = process.cwd();

const REQUIRED_MODULE_NAMES = [
  "Athlete Houze Command Center",
  "Monster Mastery",
  "Vanta",
  "GameSpeed",
  "Secrets to Athleticism AI",
  "Rex Recovery Network",
  "NILRoster",
  "NIL Base",
  "Iron Grid",
  "Alumni Impact Network",
  "Houze Wallet",
  "Recruiting FitMap",
  "Recruiting Board",
  "Demand Validation CRM",
] as const;

const REQUIRED_ATHLETE_TYPE_NAMES = [
  "Youth Foundation Athlete",
  "High School Recruit",
  "Under-Recruited / Late-Bloomer Athlete",
  "Club / Travel Team Athlete",
  "College NIL Athlete",
  "Transfer Portal / College Fit Athlete",
  "Female / Non-Revenue Sport Athlete",
  "Injured / Comeback Athlete",
  "Post-College / Pro Hopeful Athlete",
] as const;

const REQUIRED_ROUTE_PATHS = [
  "/",
  "/demo",
  "/demo/walkthrough",
  "/dashboard",
  "/dashboard/passport",
  "/dashboard/recruiter-map",
  "/ecosystem-demo",
  "/investors",
  "/investor-package",
  "/api/healthz",
] as const;

const ROUTE_TO_FILE: Record<(typeof REQUIRED_ROUTE_PATHS)[number], string> = {
  "/": "src/app/page.tsx",
  "/demo": "src/app/demo/page.tsx",
  "/demo/walkthrough": "src/app/demo/walkthrough/page.tsx",
  "/dashboard": "src/app/dashboard/page.tsx",
  "/ecosystem-demo": "src/app/ecosystem-demo/page.tsx",
  "/dashboard/passport": "src/app/dashboard/passport/page.tsx",
  "/dashboard/recruiter-map": "src/app/dashboard/recruiter-map/page.tsx",
  "/investors": "src/app/investors/page.tsx",
  "/investor-package": "src/app/investor-package/page.tsx",
  "/api/healthz": "src/app/api/healthz/route.ts",
};

const VALID_MODULE_PHASES: ModulePhase[] = ["mvp", "near-term", "future-state"];

const PUBLIC_HEALTH_SAFE_KEYS = new Set([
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

function buildPublicMvpCorpus(): string {
  return JSON.stringify({
    modules: ECOSYSTEM_MODULES,
    athletes: ATHLETE_TYPES,
    matrix: USE_CASE_MATRIX,
    journey: JOURNEY_STEPS,
    stakeholders: STAKEHOLDERS,
    timeline: TIMELINE_BUCKETS,
    hero: HERO_COPY,
    passport: DEMO_ATHLETE_PASSPORT,
    recruiter: DEMO_RECRUITER_TARGETS,
    crmSegments: CRM_SEGMENTS,
    crmMetrics: CRM_METRICS,
    investor: STATIC_INVESTOR_PROOF,
  });
}

describe("MVP safety · banned claims utility", () => {
  it("exports all 10 banned claim phrases", () => {
    expect(BANNED_CLAIMS).toHaveLength(10);
    expect(BANNED_CLAIMS).toContain("guaranteed recruiting result");
    expect(BANNED_CLAIMS).toContain("guaranteed sponsor money");
  });

  it("detects banned claims case-insensitively", () => {
    expect(containsBannedClaim("We offer a Guaranteed Scholarship program")).toBe(true);
    expect(containsBannedClaim("Momentum, not magic.")).toBe(false);
  });

  it("scanTextForBannedClaims returns all matches", () => {
    const text = "guaranteed scholarship and NCAA approved claims";
    const found = scanTextForBannedClaims(text);
    expect(found).toContain("guaranteed scholarship");
    expect(found).toContain("ncaa approved");
    expect(found).toHaveLength(2);
  });

  it("redactUnsafeDemoText removes banned phrases", () => {
    const input = "Get a guaranteed scholarship today";
    const redacted = redactUnsafeDemoText(input);
    expect(redacted).not.toContain("guaranteed scholarship");
    expect(redacted).toContain("[unsafe claim removed]");
    expect(containsBannedClaim(redacted)).toBe(false);
  });
});

describe("MVP safety · ecosystem modules", () => {
  it("includes all 14 required brand modules", () => {
    const names = ECOSYSTEM_MODULES.map((m) => m.name);
    expect(ECOSYSTEM_MODULES).toHaveLength(14);
    for (const required of REQUIRED_MODULE_NAMES) {
      expect(names).toContain(required);
    }
  });

  it("includes NIL Monster and The Grid Iron aliases", () => {
    const nilroster = ECOSYSTEM_MODULES.find((m) => m.id === "nilroster");
    const ironGrid = ECOSYSTEM_MODULES.find((m) => m.id === "iron-grid");
    expect(nilroster?.aliases).toContain("NIL Monster");
    expect(ironGrid?.aliases).toContain("The Grid Iron");
  });

  it("assigns mvp, near-term, or future-state status to every module", () => {
    for (const mod of ECOSYSTEM_MODULES) {
      expect(VALID_MODULE_PHASES).toContain(mod.status);
    }
    expect(ECOSYSTEM_MODULES.some((m) => m.status === "mvp")).toBe(true);
    expect(ECOSYSTEM_MODULES.some((m) => m.status === "near-term")).toBe(true);
    expect(ECOSYSTEM_MODULES.some((m) => m.status === "future-state")).toBe(true);
  });
});

describe("MVP safety · athlete types", () => {
  it("includes all 9 required athlete types", () => {
    expect(ATHLETE_TYPES).toHaveLength(9);
    const names = ATHLETE_TYPES.map((t) => t.name);
    for (const required of REQUIRED_ATHLETE_TYPE_NAMES) {
      expect(names).toContain(required);
    }
  });
});

describe("MVP safety · route map", () => {
  it("lists all 10 static MVP routes", () => {
    expect([...STATIC_MVP_ROUTE_PATHS]).toEqual([...REQUIRED_ROUTE_PATHS]);
    expect(STATIC_MVP_ROUTE_PATHS).toHaveLength(10);
  });

  it("maps each route to an existing app file", () => {
    for (const route of REQUIRED_ROUTE_PATHS) {
      const filePath = path.join(rootDir, ROUTE_TO_FILE[route]);
      expect(existsSync(filePath), `missing file for ${route}`).toBe(true);
    }
  });
});

describe("MVP safety · public copy corpus", () => {
  it("static MVP data avoids all banned claims", () => {
    expect(containsBannedClaim(buildPublicMvpCorpus())).toBe(false);
  });

  it("static MVP data contains no secrets or raw PII", () => {
    const corpus = buildPublicMvpCorpus();
    expect(corpus).not.toMatch(/postgresql:\/\//i);
    expect(corpus).not.toMatch(/\bsk-[a-zA-Z0-9]{10,}\b/);
    expect(corpus).not.toMatch(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    expect(corpus).not.toMatch(/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/);
    expect(containsUnsafePii(corpus)).toBe(false);
  });
});

describe("MVP safety · recruiter map", () => {
  it("does not contain private mobile numbers or minor contact info", () => {
    const serialized = JSON.stringify(DEMO_RECRUITER_TARGETS);
    expect(containsUnsafePii(serialized)).toBe(false);
    expect(serialized).not.toMatch(/"phone"/i);
    expect(serialized).not.toMatch(/"email"/i);
    expect(serialized).not.toMatch(/"mobile"/i);
    expect(serialized).not.toMatch(/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/);
  });

  it("has sourceUrl, lastVerified, consentStatus, and public contact types", () => {
    for (const target of DEMO_RECRUITER_TARGETS) {
      expect(target.sourceUrl).toMatch(/placeholder|example\.edu/i);
      expect(target.lastVerified.length).toBeGreaterThan(0);
      expect(target.lastVerifiedLabel.length).toBeGreaterThan(0);
      expect(["public-directory-only", "no-direct-contact"]).toContain(
        target.consentStatus,
      );
      expect(target.publicContactTypes.length).toBeGreaterThan(0);
    }
  });

  it("labels outreach as human-reviewed draft only", () => {
    for (const target of DEMO_RECRUITER_TARGETS) {
      expect(target.outreachTask).toMatch(/human review|draft/i);
      expect(["draft-ready", "human-review", "not-started"]).toContain(
        target.followUpStatus,
      );
    }
  });
});

describe("MVP safety · demand CRM", () => {
  it("uses placeholders only — no raw personal data", () => {
    const serialized = JSON.stringify({ CRM_SEGMENTS, CRM_METRICS });
    expect(containsUnsafePii(serialized)).toBe(false);
    expect(serialized).not.toMatch(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    expect(serialized).not.toMatch(/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/);
  });

  it("labels all metrics not yet proven", () => {
    expect(CRM_METRICS.length).toBeGreaterThan(0);
    for (const metric of CRM_METRICS) {
      expect(metric.value).toBe(NOT_YET_PROVEN_LABEL);
      expect(metric.status).toBe("not-yet-proven");
    }
  });
});

describe("MVP safety · investor package", () => {
  it("does not invent revenue, user counts, or partner commitments", () => {
    const joined = JSON.stringify(STATIC_INVESTOR_PROOF);
    expect(joined).not.toMatch(/\$[0-9,]+/);
    expect(joined).not.toMatch(/[0-9]{2,}\s+(signups|users|customers)/i);
    expect(joined).not.toMatch(/partner commitment|committed partner/i);
  });

  it("labels traction as not yet proven where needed", () => {
    expect(STATIC_INVESTOR_PROOF.notYetProven.length).toBeGreaterThan(0);
    const joined = JSON.stringify(STATIC_INVESTOR_PROOF);
    expect(joined).toContain(NOT_YET_PROVEN_LABEL);
  });
});

describe("MVP safety · health endpoint payload", () => {
  it("returns only safe PublicHealthSafe keys", () => {
    const payload = buildStaticHealthPayload();
    for (const key of Object.keys(payload)) {
      expect(PUBLIC_HEALTH_SAFE_KEYS.has(key), `unexpected key: ${key}`).toBe(true);
    }
  });

  it("does not expose env values, secrets, contact info, or athlete graph JSON", () => {
    const serialized = JSON.stringify(buildStaticHealthPayload());
    expect(serialized).not.toMatch(/DATABASE_URL/i);
    expect(serialized).not.toMatch(/postgresql:\/\//i);
    expect(serialized).not.toMatch(/\bsk-[a-zA-Z0-9]{10,}\b/);
    expect(serialized).not.toMatch(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    expect(serialized).not.toMatch(/"athleteGraph"/i);
    expect(serialized).not.toMatch(/"nodes"\s*:/);
    expect(serialized).not.toMatch(/"edges"\s*:/);
    expect(containsUnsafePii(serialized)).toBe(false);
  });
});
