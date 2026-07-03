import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hasUnsafeGuaranteeLanguage } from "@/lib/demo/types";
import {
  getInvestorProofSummaryStatic,
  getPublicDemoSummary,
  PITCH_DECK_SLIDES,
} from "@/lib/pitch-deck";

const docsDir = path.join(process.cwd(), "docs");
const appDir = path.join(process.cwd(), "src/app");

function lineUsesBannedLanguageAffirmatively(line: string): boolean {
  const trimmed = line.trim();
  if (
    trimmed.startsWith("- Guaranteed") ||
    trimmed.startsWith("| Guaranteed") ||
    trimmed.includes("Do not say") ||
    trimmed.includes("Do not claim") ||
    trimmed.includes("Do not guarantee") ||
    trimmed.includes("not hope or") ||
    trimmed.includes("not deal guarantees") ||
    trimmed.includes("outcome guarantees") ||
    trimmed.includes("not a guarantee") ||
    trimmed.includes("≠ guaranteed") ||
    trimmed.includes("Banned Claims") ||
    trimmed.includes("## Banned")
  ) {
    return false;
  }
  return BANNED_DOC_PATTERNS.some((pattern) => pattern.test(line));
}

function docHasAffirmativeBannedLanguage(content: string): string | null {
  for (const line of content.split("\n")) {
    if (lineUsesBannedLanguageAffirmatively(line)) {
      return line.trim();
    }
  }
  return null;
}

const BANNED_DOC_PATTERNS = [
  /guaranteed scholarship/i,
  /guaranteed recruiting result/i,
  /guaranteed NIL deal/i,
  /guaranteed sponsor money/i,
  /guaranteed followers/i,
  /guaranteed offer/i,
  /ncaa approved/i,
  /compliance guaranteed/i,
  /injury proof/i,
  /prevents injury/i,
];

const SPRINT_10_DOCS = [
  "FOUNDER_DEMO_SCRIPT.md",
  "INVESTOR_PACKAGE.md",
  "BUYER_ONE_PAGER.md",
  "SAFETY_CLAIMS.md",
  "UPDATED_PITCH_DECK_ALIGNMENT.md",
];

describe("Sprint 10 · getPublicDemoSummary", () => {
  it("returns deck-aligned headline, subheadline, proof, trust, and moat lines", () => {
    const summary = getPublicDemoSummary();
    expect(summary.headline).toBe("The AI Growth Staff for the Modern Athlete");
    expect(summary.subheadline).toBe(
      "The athlete trains. Athlete Houze runs the growth engine.",
    );
    expect(summary.proofLine).toBe(
      "Effort becomes proof. Proof becomes trust. Trust becomes opportunity.",
    );
    expect(summary.trustLine).toBe("Momentum, not magic.");
    expect(summary.moatLine).toBe("The moat is the Athlete Graph.");
  });
});

describe("Sprint 10 · getInvestorProofSummary", () => {
  it("includes all deck narrative sections including Athlete Graph moat", () => {
    const summary = getInvestorProofSummaryStatic();
    expect(summary.deckThesis).toContain("AI Growth Staff");
    expect(summary.problem).toContain("invisible");
    expect(summary.familyPain).toContain("momentum");
    expect(summary.growthEngineSolution).toContain("growth engine");
    expect(summary.agentSystem).toContain("agent");
    expect(summary.trainingIntelligence).toContain("what to train");
    expect(summary.recruitingFit).toContain("fit");
    expect(summary.contentDistribution).toContain("content");
    expect(summary.nilRosterConversion).toContain("NILRoster");
    expect(summary.sponsorReliability).toContain("proof");
    expect(summary.alumniGrowthChannel.toLowerCase()).toContain("alumni");
    expect(summary.stakeholderMomentum).toContain("stakeholder");
    expect(summary.monetizationPath).toContain("assessments");
    expect(summary.wedgeStrategy).toContain("Growth Sprint");
    expect(summary.safetyTrust).toContain("Momentum, not magic");
    expect(summary.athleteGraphMoat).toContain("Athlete Graph");
    expect(summary.currentProof.length).toBeGreaterThan(0);
    expect(summary.notYetProven.length).toBeGreaterThan(0);
    expect(summary.nextMilestones.length).toBeGreaterThan(0);
  });

  it("static summary does not fabricate traction metrics", () => {
    const summary = getInvestorProofSummaryStatic();
    const serialized = JSON.stringify(summary);
    expect(serialized).not.toMatch(/\$\d{3,}/);
    expect(serialized).not.toMatch(/1000\+ athletes/i);
    expect(serialized).not.toMatch(/guaranteed scholarship/i);
    expect(serialized).not.toMatch(/guaranteed NIL deal/i);
    expect(summary.currentProof.every((p) => !p.match(/^\d+ customers/i))).toBe(
      true,
    );
  });
});

describe("Sprint 10 · /demo page positioning", () => {
  it("includes AI Growth Staff positioning", () => {
    const source = readFileSync(path.join(appDir, "demo/page.tsx"), "utf8");
    const component = readFileSync(
      path.join(process.cwd(), "src/components/pitch-deck/PublicDemoPage.tsx"),
      "utf8",
    );
    expect(source).toContain("PublicDemoPage");
    expect(component).toContain("AI Growth Staff");
    expect(component).toContain("getPublicDemoSummary");
  });

  it('includes "Momentum, not magic" trust promise', () => {
    const component = readFileSync(
      path.join(process.cwd(), "src/components/pitch-deck/PublicDemoPage.tsx"),
      "utf8",
    );
    expect(component).toContain("summary.trustLine");
    expect(getPublicDemoSummary().trustLine).toBe("Momentum, not magic.");
  });
});

describe("Sprint 10 · /investor-package deck narrative", () => {
  it("follows deck order sections", () => {
    const component = readFileSync(
      path.join(process.cwd(), "src/components/pitch-deck/InvestorPackagePage.tsx"),
      "utf8",
    );
    expect(component).toContain('id: "problem"');
    expect(component).toContain('id: "family-pain"');
    expect(component).toContain('id: "moat"');
    expect(component).toContain("Athlete Graph");
    const page = readFileSync(
      path.join(appDir, "investor-package/page.tsx"),
      "utf8",
    );
    expect(page).toContain("getInvestorProofSummary");
  });

  it("page loads summary from getInvestorProofSummary with db", () => {
    const source = readFileSync(
      path.join(appDir, "investor-package/page.tsx"),
      "utf8",
    );
    expect(source).toContain("getInvestorProofSummary");
    expect(source).not.toMatch(/1000\+/);
    expect(source).not.toContain("guaranteed recruiting");
  });
});

describe("Sprint 10 · pitch deck slides metadata", () => {
  it("defines 20 slides with route mappings", () => {
    expect(PITCH_DECK_SLIDES).toHaveLength(20);
    expect(PITCH_DECK_SLIDES[0]?.routePath).toBe("/demo");
    expect(PITCH_DECK_SLIDES[19]?.publicSafeCopy).toContain("Recruiting-Ready");
  });
});

describe("Sprint 10 · docs pitch deck alignment", () => {
  it("includes updated pitch deck alignment doc", () => {
    const content = readFileSync(
      path.join(docsDir, "UPDATED_PITCH_DECK_ALIGNMENT.md"),
      "utf8",
    );
    expect(content).toContain("20-Slide Outline");
    expect(content).toContain("/demo");
    expect(content).toContain("/investor-package");
  });

  it("founder demo script maps slides to routes", () => {
    const content = readFileSync(
      path.join(docsDir, "FOUNDER_DEMO_SCRIPT.md"),
      "utf8",
    );
    expect(content).toContain("Open `/demo`");
    expect(content).toContain("/dashboard/passport");
    expect(content).toContain("Recruiting-Ready");
  });

  for (const file of SPRINT_10_DOCS) {
    it(`${file} does not use banned guarantee language affirmatively`, () => {
      const content = readFileSync(path.join(docsDir, file), "utf8");
      if (file === "SAFETY_CLAIMS.md") {
        expect(content).toMatch(/## Allowed Terms/);
        expect(content).toMatch(/## Banned Claims/);
        expect(content).toContain("momentum");
        expect(content).toContain("growth sprint");
        return;
      }
      const violation = docHasAffirmativeBannedLanguage(content);
      expect(violation).toBeNull();
    });
  }

  it("SAFETY_CLAIMS lists banned deck terms explicitly", () => {
    const content = readFileSync(path.join(docsDir, "SAFETY_CLAIMS.md"), "utf8");
    expect(content).toContain("Guaranteed recruiting result");
    expect(content).toContain("NCAA approved");
    expect(content.toLowerCase()).toContain("prevents injury");
  });
});

describe("Sprint 10 · docs allowed terms", () => {
  it("SAFETY_CLAIMS lists allowed deck-safe terms", () => {
    const content = readFileSync(path.join(docsDir, "SAFETY_CLAIMS.md"), "utf8");
    expect(content).toContain("momentum");
    expect(content).toContain("opportunity-readiness");
    expect(content).toContain("growth sprint");
  });
});

describe("Sprint 10 · public-safe closing rewrite", () => {
  it('uses "Recruiting-Ready" not "Get Recruited" on public demo', () => {
    const component = readFileSync(
      path.join(process.cwd(), "src/components/pitch-deck/PublicDemoPage.tsx"),
      "utf8",
    );
    expect(component).toContain("PUBLIC_SAFE_CLOSING_LINE");
    expect(component).not.toMatch(/\bGet Recruited\b/i);
  });

  it("investor deck slide 20 uses public-safe title", async () => {
    const { investorDeckSlides } = await import("@/lib/investor-deck");
    const slide20 = investorDeckSlides.find((s) => s.id === 20);
    expect(slide20?.title).toContain("Recruiting-Ready");
    expect(slide20?.title).not.toMatch(/\bGet Recruited\b/i);
  });
});

describe("Sprint 10 · guarantee language guard", () => {
  it("detects expanded banned patterns", () => {
    expect(hasUnsafeGuaranteeLanguage("NCAA approved program")).toBe(true);
    expect(hasUnsafeGuaranteeLanguage("compliance guaranteed")).toBe(true);
    expect(hasUnsafeGuaranteeLanguage("prevents injury")).toBe(true);
    expect(hasUnsafeGuaranteeLanguage("momentum, not magic")).toBe(false);
    expect(hasUnsafeGuaranteeLanguage("Get Recruiting-Ready")).toBe(false);
  });
});

describe("Sprint 10 · required deliverables exist", () => {
  it("/demo route is present", () => {
    expect(() =>
      readFileSync(path.join(appDir, "demo/page.tsx"), "utf8"),
    ).not.toThrow();
  });

  it("required pitch deck docs exist", () => {
    for (const file of SPRINT_10_DOCS) {
      expect(() => readFileSync(path.join(docsDir, file), "utf8")).not.toThrow();
    }
  });
});

describe("Sprint 10 · public copy safety", () => {
  const publicSources = [
    "src/components/pitch-deck/PublicDemoPage.tsx",
    "src/components/hero/CinematicHero.tsx",
    "src/components/layout/AnnouncementBar.tsx",
    "src/components/investor/InvestorSection.tsx",
    "src/app/demo/page.tsx",
  ];

  const unsafeOutcomePatterns = [
    /\bget paid\b/i,
    /\bget recruited\b/i,
    /\bwill get recruited\b/i,
    /\bearn at scale\b/i,
  ];

  for (const relPath of publicSources) {
    it(`${relPath} avoids outcome-ish public promises`, () => {
      const content = readFileSync(path.join(process.cwd(), relPath), "utf8");
      for (const pattern of unsafeOutcomePatterns) {
        expect(content).not.toMatch(pattern);
      }
    });
  }

  it("getPublicDemoSummary required phrases are present on /demo", () => {
    const summary = getPublicDemoSummary();
    const demoPage = readFileSync(
      path.join(process.cwd(), "src/components/pitch-deck/PublicDemoPage.tsx"),
      "utf8",
    );
    expect(demoPage).toContain("AI Growth Staff for the Modern Athlete");
    expect(demoPage).toContain("{summary.headline}");
    expect(demoPage).toContain("The athlete trains. Athlete Houze runs the growth engine.");
    expect(demoPage).toContain("getPublicDemoSummary");
    expect(summary.proofLine).toContain("Effort becomes proof");
    expect(summary.trustLine).toBe("Momentum, not magic.");
  });
});

describe("Sprint 10 · privacy/secrets regression", () => {
  it("deployment docs still avoid secrets and guarantee language", () => {
    const operationalDocs = [
      "DEPLOYMENT_CHECKLIST.md",
      "ENVIRONMENT.md",
      "ROLLBACK_PLAN.md",
    ];
    for (const file of operationalDocs) {
      const content = readFileSync(path.join(docsDir, file), "utf8");
      expect(content).not.toMatch(/postgresql:\/\/[^\s]*:[^\s]*@/);
      expect(content).not.toMatch(/\bsk-[a-zA-Z0-9]{20,}\b/);
      expect(content.toLowerCase()).not.toMatch(/guaranteed scholarship/);
    }
  });

  it("pitch-deck summary modules do not embed env secrets", () => {
    const summary = getInvestorProofSummaryStatic();
    const demo = getPublicDemoSummary();
    const serialized = JSON.stringify({ summary, demo });
    expect(serialized).not.toMatch(/postgresql:\/\//);
    expect(serialized).not.toMatch(/\bsk-[a-zA-Z0-9]{10,}\b/);
  });
});
