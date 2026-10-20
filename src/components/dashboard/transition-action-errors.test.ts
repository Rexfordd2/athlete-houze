import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.join(process.cwd(), "src/components/dashboard");

describe("dashboard transitions report failed requests instead of throwing", () => {
  it.each([
    "DashboardActions.tsx",
    "GeneratePlanButton.tsx",
    "OrchestrationPanel.tsx",
    "NilRosterConnectionCard.tsx",
  ])("%s catches rejected actions and shows a status", (file) => {
    const src = readFileSync(path.join(root, file), "utf8");
    expect(src).toMatch(/catch\s*\{/);
    expect(src).toMatch(/set(Error|Message)\(/);
  });

  it("surfaces unsuccessful action results", () => {
    for (const file of ["DashboardActions.tsx", "OrchestrationPanel.tsx"]) {
      const src = readFileSync(path.join(root, file), "utf8");
      expect(src).toMatch(/if \(!result\.success\) setError/);
    }
  });
});
