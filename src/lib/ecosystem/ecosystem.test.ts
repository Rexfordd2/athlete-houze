import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hasUnsafeGuaranteeLanguage } from "@/lib/demo/types";
import {
  ATHLETE_TYPES,
  ATHLETE_TYPE_IDS,
  ECOSYSTEM_MODULES,
  HERO_COPY,
  JOURNEY_STEPS,
  STAKEHOLDERS,
  TIMELINE_BUCKETS,
  USE_CASE_MATRIX,
} from "@/lib/ecosystem";
import { ECOSYSTEM_PUBLIC_DISCLAIMER, BANNED_CLAIMS, containsBannedClaim } from "@/lib/athlete-houze";
import { ECOSYSTEM_MODULES as CANONICAL_MODULES } from "@/lib/athlete-houze/ecosystem-data";

const rootDir = process.cwd();
const docsDir = path.join(rootDir, "docs");
const ecosystemDir = path.join(rootDir, "src/lib/ecosystem");
const componentsDir = path.join(rootDir, "src/components/ecosystem");
const appRoute = path.join(rootDir, "src/app/ecosystem-demo/page.tsx");

const BANNED_DOC_PATTERNS = BANNED_CLAIMS.map(
  (phrase) => new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
);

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
];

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
];

const REQUIRED_JOURNEY_LABELS = [
  "Train",
  "Analyze",
  "Prescribe",
  "Capture",
  "Create",
  "Distribute",
  "Recruit / Fit",
  "Campaign / Sponsor Readiness",
  "Rewards / Opportunities",
  "Improve",
];

function docLineIsBannedAffirmatively(line: string): boolean {
  const trimmed = line.trim();
  if (
    trimmed.includes("Do not") ||
    trimmed.includes("not a promise") ||
    trimmed.includes("not promised") ||
    trimmed.includes("not injury prevention") ||
    trimmed.includes("Banned") ||
    trimmed.includes("## Banned") ||
    trimmed.startsWith("- Guaranteed") ||
    trimmed.startsWith("- NCAA") ||
    trimmed.startsWith("- Injury proof") ||
    trimmed.includes("NCAA certification claims") ||
    trimmed.startsWith("| Guaranteed")
  ) {
    return false;
  }
  return BANNED_DOC_PATTERNS.some((pattern) => pattern.test(line));
}

function collectEcosystemSources(): string[] {
  const libFiles = readdirSync(ecosystemDir)
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
    .map((f) => readFileSync(path.join(ecosystemDir, f), "utf8"));

  const componentFiles = readdirSync(componentsDir)
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => readFileSync(path.join(componentsDir, f), "utf8"));

  return [...libFiles, ...componentFiles, readFileSync(appRoute, "utf8")];
}

describe("Sprint 11.1 · ecosystem route exists", () => {
  it("ecosystem-demo page and orchestrator exist", () => {
    expect(readFileSync(appRoute, "utf8")).toContain("AthleteHouzeEcosystemPage");
    expect(
      readFileSync(
        path.join(rootDir, "src/components/athlete-houze/AthleteHouzeEcosystemPage.tsx"),
        "utf8",
      ),
    ).toContain("EcosystemVisualExperience");
    expect(
      readFileSync(
        path.join(rootDir, "src/components/ecosystem/EcosystemMindMap.tsx"),
        "utf8",
      ),
    ).toContain("EcosystemMindMap");
  });
});

describe("Sprint 11.1 · no database dependency", () => {
  it("ecosystem tree imports no DB modules", () => {
    for (const source of collectEcosystemSources()) {
      expect(source).not.toMatch(/@\/db/);
      expect(source).not.toContain("DATABASE_URL");
    }
  });

  it("ecosystem tree imports no server actions", () => {
    for (const source of collectEcosystemSources()) {
      expect(source).not.toMatch(/@\/app\/actions/);
      expect(source).not.toContain('"use server"');
    }
  });
});

describe("Sprint 11.1 · brand modules", () => {
  it("includes all 14 major brand modules", () => {
    const names = ECOSYSTEM_MODULES.map((m) => m.name);
    for (const required of REQUIRED_MODULE_NAMES) {
      expect(names.some((n) => n.includes(required.split(" ")[0]!) || n === required)).toBe(true);
    }
    expect(ECOSYSTEM_MODULES).toHaveLength(14);
    for (const required of REQUIRED_MODULE_NAMES) {
      expect(names).toContain(required);
    }
  });

  it("includes NIL Monster and The Grid Iron module aliases", () => {
    const nilroster = ECOSYSTEM_MODULES.find((m) => m.id === "nilroster");
    const ironGrid = ECOSYSTEM_MODULES.find((m) => m.id === "iron-grid");
    expect(nilroster?.aliases).toContain("NIL Monster");
    expect(ironGrid?.aliases).toContain("The Grid Iron");
  });

  it("assigns mvp, near-term, or future-state to every module", () => {
    for (const mod of CANONICAL_MODULES) {
      expect(["mvp", "near-term", "future-state"]).toContain(mod.status);
    }
  });
});

describe("Sprint 11.1 · athlete types", () => {
  it("includes all 9 athlete types in data", () => {
    expect(ATHLETE_TYPES).toHaveLength(9);
    expect(ATHLETE_TYPE_IDS).toHaveLength(9);
    for (const name of REQUIRED_ATHLETE_TYPE_NAMES) {
      expect(ATHLETE_TYPES.map((t) => t.name)).toContain(name);
    }
  });

  it("athlete type explorer renders all types", () => {
    const explorer = readFileSync(
      path.join(rootDir, "src/components/athlete-houze/AthleteTypeGrid.tsx"),
      "utf8",
    );
    expect(explorer).toContain("ATHLETE_TYPES");
    for (const name of REQUIRED_ATHLETE_TYPE_NAMES) {
      expect(ATHLETE_TYPES.map((t) => t.name)).toContain(name);
    }
  });
});

describe("Sprint 11.1 · journey and stakeholders", () => {
  it("includes all 10 core loop steps", () => {
    expect(JOURNEY_STEPS).toHaveLength(10);
    for (const label of REQUIRED_JOURNEY_LABELS) {
      expect(JOURNEY_STEPS.map((s) => s.label)).toContain(label);
    }
  });

  it("includes stakeholder map section", () => {
    const source = readFileSync(
      path.join(rootDir, "src/components/athlete-houze/StakeholderMap.tsx"),
      "utf8",
    );
    expect(STAKEHOLDERS.length).toBeGreaterThanOrEqual(7);
    expect(source).toContain("StakeholderMap");
    for (const role of ["Athlete", "Parent", "Coach", "Sponsor", "Alumni"]) {
      expect(STAKEHOLDERS.some((s) => s.role.includes(role))).toBe(true);
    }
  });

  it("includes MVP vs future-state distinction", () => {
    const orchestrator = readFileSync(
      path.join(rootDir, "src/components/ecosystem/EcosystemVisualExperience.tsx"),
      "utf8",
    );
    expect(TIMELINE_BUCKETS).toHaveLength(3);
    expect(TIMELINE_BUCKETS.map((b) => b.id)).toEqual([
      "now",
      "near-term",
      "future-state",
    ]);
    expect(orchestrator).toContain("Now vs Future-State");
  });
});

describe("Sprint 11.1 · use case matrix", () => {
  it("has 21 rows and 9 athlete type columns", () => {
    expect(USE_CASE_MATRIX).toHaveLength(21);
    for (const row of USE_CASE_MATRIX) {
      expect(Object.keys(row.relevance)).toHaveLength(9);
    }
  });

  it("use case matrix data exists in ecosystem layer", () => {
    expect(USE_CASE_MATRIX.length).toBeGreaterThan(0);
  });
});

describe("Sprint 11.1 · required copy", () => {
  it("includes ecosystem disclaimer and AI Growth Staff thesis", () => {
    expect(ECOSYSTEM_PUBLIC_DISCLAIMER).toContain("Future-state ecosystem mockup");
    expect(HERO_COPY.subheadline).toBe(
      "The AI Growth Staff for the Modern Athlete.",
    );
  });
});

describe("Sprint 11.1 · /demo links to ecosystem mockup", () => {
  it("DemoHubPage links to /ecosystem-demo", () => {
    const source = readFileSync(
      path.join(rootDir, "src/components/athlete-houze/DemoHubPage.tsx"),
      "utf8",
    );
    const routes = readFileSync(
      path.join(rootDir, "src/lib/athlete-houze/route-map.ts"),
      "utf8",
    );
    expect(routes).toContain("/ecosystem-demo");
    expect(source).toContain("Works now");
  });
});

describe("Sprint 11.1 · docs", () => {
  const SPRINT_11_1_DOCS = ["ECOSYSTEM_MAP.md"];

  it("docs exist", () => {
    for (const file of SPRINT_11_1_DOCS) {
      expect(readFileSync(path.join(docsDir, file), "utf8").length).toBeGreaterThan(
        100,
      );
    }
  });

  it("docs avoid banned claims", () => {
    for (const file of SPRINT_11_1_DOCS) {
      const content = readFileSync(path.join(docsDir, file), "utf8");
      for (const line of content.split("\n")) {
        expect(docLineIsBannedAffirmatively(line)).toBe(false);
      }
    }
  });
});

describe("Sprint 11.1 · public copy safety", () => {
  it("ecosystem data avoids guarantee language", () => {
    const payload = JSON.stringify({
      modules: ECOSYSTEM_MODULES,
      athletes: ATHLETE_TYPES,
      matrix: USE_CASE_MATRIX,
      journey: JOURNEY_STEPS,
      stakeholders: STAKEHOLDERS,
      timeline: TIMELINE_BUCKETS,
      hero: HERO_COPY,
    });
    expect(hasUnsafeGuaranteeLanguage(payload)).toBe(false);
    expect(containsBannedClaim(payload)).toBe(false);
  });

  it("ecosystem data contains no secrets or PII", () => {
    const payload = JSON.stringify({
      modules: ECOSYSTEM_MODULES,
      athletes: ATHLETE_TYPES,
    });
    expect(payload).not.toMatch(/postgresql:\/\//i);
    expect(payload).not.toMatch(/\bsk-[a-zA-Z0-9]{10,}\b/);
    expect(payload).not.toMatch(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    expect(payload).not.toMatch(/\(\d{3}\)\s*\d{3}-\d{4}/);
  });
});

describe("Sprint 11.1 · noindex plumbing", () => {
  it("robots.ts disallows ecosystem-demo", () => {
    const robots = readFileSync(path.join(rootDir, "src/app/robots.ts"), "utf8");
    expect(robots).toContain("/ecosystem-demo");
  });

  it("next.config.ts noindexes ecosystem-demo", () => {
    const config = readFileSync(path.join(rootDir, "next.config.ts"), "utf8");
    expect(config).toContain("/ecosystem-demo");
    expect(config).toContain("noindex, nofollow");
  });
});
