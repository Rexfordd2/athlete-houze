import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeExternalRouteContent } from "./external-route-checks";
import {
  checkLegacyRecruiterMapSurface,
  findPublicSurfaceLeaks,
  isExplicitDemoSurface,
} from "./public-surface-safety";

const rootDir = process.cwd();

describe("public surface safety", () => {
  it("treats /demo paths as explicit Demo surfaces", () => {
    expect(isExplicitDemoSurface("/demo")).toBe(true);
    expect(isExplicitDemoSurface("/demo/contact-tools")).toBe(true);
    expect(isExplicitDemoSurface("/dashboard/recruiter-map")).toBe(false);
    expect(isExplicitDemoSurface("/football")).toBe(false);
  });

  it("blocks fictional sample schools on live-beta paths", () => {
    const leaks = findPublicSurfaceLeaks(
      "/dashboard/recruiter-map",
      "<html>Fictional sample schools — replace with your research</html>",
    );
    expect(leaks.some((l) => l.includes("fictional_sample_schools"))).toBe(true);
  });

  it("allows fictional sample schools on labeled Demo surfaces", () => {
    const leaks = findPublicSurfaceLeaks(
      "/demo/contact-tools",
      "<html><p>Demo</p>Fictional sample schools — replace with your research</html>",
    );
    expect(leaks).toEqual([]);
  });

  it("blocks football-contact-engine and CSV path leaks on every public surface", () => {
    const body =
      "Import from tools/football-contact-engine/outputs/contact_lake_all_contacts.csv";
    for (const route of ["/demo/contact-tools", "/dashboard", "/football"]) {
      const leaks = findPublicSurfaceLeaks(route, body);
      expect(leaks.some((l) => l.includes("football_contact_engine_path"))).toBe(
        true,
      );
      expect(leaks.some((l) => l.includes("contact_lake_csv"))).toBe(true);
    }
  });

  it("blocks Windows and Unix absolute user paths", () => {
    expect(
      findPublicSurfaceLeaks(
        "/",
        String.raw`Path: C:\Users\ops\Athlete Houze\tools\x.csv`,
      ).some((l) => l.includes("windows_user_path")),
    ).toBe(true);
    expect(
      findPublicSurfaceLeaks("/", "/Users/ops/project/data/file.csv").some((l) =>
        l.includes("unix_user_path"),
      ),
    ).toBe(true);
  });

  it("fails stale Recruiter Map HTTP 200 with obsolete UI", () => {
    const blockers = checkLegacyRecruiterMapSurface(
      "/dashboard/recruiter-map",
      200,
      "<html>Recruiter Map Football Opportunity Graph Fictional sample schools tools/football-contact-engine</html>",
    );
    expect(blockers.length).toBeGreaterThan(0);
    expect(blockers.join(" ")).toMatch(/expected redirect/i);
  });

  it("accepts Recruiter Map redirect without body fiction checks as pass via analyzer", () => {
    const result = analyzeExternalRouteContent("/dashboard/recruiter-map", 307, "");
    expect(result.passed).toBe(true);
    expect(result.warnings.some((w) => w.includes("Recruiting Board"))).toBe(
      true,
    );
  });

  it("analyzer fails live stale Recruiter Map HTML (observed host shape)", () => {
    const result = analyzeExternalRouteContent(
      "/dashboard/recruiter-map",
      200,
      `<html>Target board starter Fictional sample schools tools/football-contact-engine/outputs/contact_lake.csv Recruiter Map Football Opportunity Graph</html>`,
    );
    expect(result.passed).toBe(false);
    expect(result.blockers.join("\n")).toMatch(/expected redirect|fictional|football_contact/i);
  });

  it("RC Recruiter Map page redirects and does not mount value experience", () => {
    const source = readFileSync(
      path.join(rootDir, "src/app/dashboard/recruiter-map/page.tsx"),
      "utf8",
    );
    expect(source).toContain("redirect(");
    expect(source).toContain("buildRecruiterMapRedirectTarget");
    expect(source).not.toContain("RecruiterMapValueExperience");
    expect(source).not.toContain("Fictional sample schools");
  });

  it("client football opportunity graph uses opaque labels only", () => {
    const source = readFileSync(
      path.join(rootDir, "src/lib/athlete-houze/football-opportunity-graph.ts"),
      "utf8",
    );
    expect(source).not.toContain("tools/football-contact-engine");
    expect(source).not.toMatch(/contact_lake_all_contacts\.csv/);
    expect(source).toContain("Operator contact lake export");
  });

  it("demo contact-tools keeps fiction behind Demo banner", () => {
    const source = readFileSync(
      path.join(rootDir, "src/app/demo/contact-tools/page.tsx"),
      "utf8",
    );
    expect(source).toContain("RecruiterMapValueExperience");
    expect(source).toMatch(/Demo/i);
    expect(source).toMatch(/fictional/i);
  });
});
