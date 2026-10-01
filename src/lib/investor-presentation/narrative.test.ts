import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BANNED_CLAIMS } from "@/lib/athlete-houze/safety";
import {
  assertPublicClaimsPermitted,
  getInvestorClaimById,
} from "@/data/investor-proof";
import {
  CORE_GROWTH_LOOP,
  FUTURE_ECOSYSTEM_EXPANSION,
  INVESTOR_NARRATIVE_SECTIONS,
  INVESTOR_PROOF_LABELS,
  listNarrativeEvidenceViolations,
} from "./narrative";

describe("investor presentation narrative", () => {
  it("defines exactly 20 sections in required order", () => {
    expect(INVESTOR_NARRATIVE_SECTIONS).toHaveLength(20);
    expect(INVESTOR_NARRATIVE_SECTIONS.map((s) => s.id)).toEqual([
      "thesis",
      "problem",
      "tools-fail",
      "football-wedge",
      "live-product",
      "family-workflow",
      "athlete-graph",
      "recruiting-board",
      "interdisciplinary",
      "moat",
      "stakeholders",
      "business-model",
      "gtm",
      "evidence-today",
      "unproven",
      "roadmap",
      "trust-safety",
      "founder-fit",
      "ask",
      "cta",
    ]);
    expect(INVESTOR_NARRATIVE_SECTIONS.every((s, i) => s.number === i + 1)).toBe(
      true,
    );
  });

  it("states the primary thesis", () => {
    const thesis = INVESTOR_NARRATIVE_SECTIONS[0];
    expect(thesis?.headline).toContain(
      "Athlete Houze is the AI Growth Staff for the Modern Athlete",
    );
    expect(CORE_GROWTH_LOOP).toHaveLength(8);
  });

  it("wires every evidence claim to a public registry row", () => {
    expect(listNarrativeEvidenceViolations()).toEqual([]);
    expect(assertPublicClaimsPermitted(BANNED_CLAIMS)).toEqual([]);

    for (const section of INVESTOR_NARRATIVE_SECTIONS) {
      for (const claimId of section.evidenceClaimIds) {
        const claim = getInvestorClaimById(claimId);
        expect(claim, claimId).toBeDefined();
        expect(claim!.publicDisplayPermission).toBe(true);
        expect(INVESTOR_PROOF_LABELS[claim!.proofType]).toBeTruthy();
      }
    }
  });

  it("does not surface private contact lake or demo revenue in narrative text", () => {
    const blob = JSON.stringify(INVESTOR_NARRATIVE_SECTIONS);
    expect(blob).not.toMatch(/\b680\b/);
    expect(blob).not.toMatch(/offerPriceCents|1500000|29900/);
    expect(blob.toLowerCase()).not.toContain("guaranteed recruiting result");
    expect(blob.toLowerCase()).not.toContain("guaranteed scholarship");
  });

  it("labels business models as hypotheses and ask as fundraising", () => {
    const business = INVESTOR_NARRATIVE_SECTIONS.find((s) => s.id === "business-model");
    const ask = INVESTOR_NARRATIVE_SECTIONS.find((s) => s.id === "ask");
    expect(business?.hypotheses?.every((h) => /hypothesis/i.test(h))).toBe(true);
    expect(ask?.body.join(" ").toLowerCase()).toContain("not revenue");
    expect(ask?.bullets?.some((b) => b.includes("~$300K"))).toBe(true);
  });

  it("shows future ecosystem only as Next/Later expansion after wedge", () => {
    expect(FUTURE_ECOSYSTEM_EXPANSION.map((m) => m.name)).toEqual([
      "Monster Mastery",
      "Vanta",
      "GameSpeed",
      "NILRoster",
      "NIL Base",
      "Secrets to Athleticism AI",
      "Rex Recovery Network",
      "Iron Grid",
      "Alumni Impact Network",
    ]);
    expect(
      FUTURE_ECOSYSTEM_EXPANSION.every(
        (m) => m.horizon === "next" || m.horizon === "later",
      ),
    ).toBe(true);
    const roadmap = INVESTOR_NARRATIVE_SECTIONS.find((s) => s.id === "roadmap");
    const wedgeIdx = INVESTOR_NARRATIVE_SECTIONS.findIndex(
      (s) => s.id === "football-wedge",
    );
    const roadmapIdx = INVESTOR_NARRATIVE_SECTIONS.findIndex(
      (s) => s.id === "roadmap",
    );
    expect(roadmapIdx).toBeGreaterThan(wedgeIdx);
    expect(roadmap?.roadmapItems?.some((i) => i.label === "Monster Mastery")).toBe(
      true,
    );
  });

  it("limits founder credentials to documented EST. 2023", () => {
    const founder = INVESTOR_NARRATIVE_SECTIONS.find((s) => s.id === "founder-fit");
    expect(founder?.body.join(" ")).toContain("EST. 2023");
    expect(founder?.body.join(" ").toLowerCase()).toContain("do not invent");
  });

  it("CTA section exposes direct evidence paths without a public lead form", () => {
    const cta = INVESTOR_NARRATIVE_SECTIONS.find((s) => s.id === "cta");
    expect(cta?.cta).toBe(true);
    expect(cta?.proofLinks?.some((l) => l.href === "/demo")).toBe(true);
    const presentation = readFileSync(
      path.join(process.cwd(), "src/components/investor/InvestorPresentation.tsx"),
      "utf8",
    );
    expect(presentation).not.toContain("<InvestorForm");
    expect(presentation).toContain('href="/investor-deck"');
    expect(presentation).toContain('href="/investor-package"');
    expect(presentation).toContain("presentation");
    expect(presentation).toContain("print");
    expect(presentation).toContain("View 20-slide deck");
    expect(presentation).toContain("progressbar");
  });

  it("route files redirect legacy bookmarks and render /investors", () => {
    const investors = readFileSync(
      path.join(process.cwd(), "src/app/investors/page.tsx"),
      "utf8",
    );
    const legacy = readFileSync(
      path.join(process.cwd(), "src/app/investor-package/page.tsx"),
      "utf8",
    );
    const config = readFileSync(
      path.join(process.cwd(), "next.config.ts"),
      "utf8",
    );
    expect(investors).toContain("InvestorPresentation");
    expect(legacy).toContain('redirect("/investors")');
    expect(config).toContain('source: "/investor-package"');
    expect(config).toContain('destination: "/investors"');
  });

  it("does not create conflicting live_product labels for unproven domain/dashboard", () => {
    const live = INVESTOR_NARRATIVE_SECTIONS.find((s) => s.id === "live-product");
    const domain = getInvestorClaimById("inv-prod-custom-domain");
    const dashboard = getInvestorClaimById("inv-prod-dashboard");
    expect(live?.evidenceClaimIds).toContain("inv-prod-custom-domain");
    expect(domain?.proofType).not.toBe("live_product");
    expect(dashboard?.proofType).not.toBe("live_product");
  });
});
