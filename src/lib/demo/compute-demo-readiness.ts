import type { DemoReadinessCheckRow } from "@/db/schema/demo";
import type { SafeDemoReadinessCheck } from "./types";

type DemoReadinessCheckCategory = DemoReadinessCheckRow["category"];
type DemoReadinessCheckStatus = DemoReadinessCheckRow["status"];

const STATUS_WEIGHTS: Record<DemoReadinessCheckStatus, number> = {
  pass: 1,
  warning: 0.5,
  fail: 0,
  not_run: 0,
};

export function computeDemoReadinessScore(
  checks: SafeDemoReadinessCheck[],
): { score: number; breakdown: Record<string, number> } {
  const breakdown: Record<string, number> = {};
  const byCategory = new Map<DemoReadinessCheckCategory, SafeDemoReadinessCheck[]>();

  for (const check of checks) {
    const list = byCategory.get(check.category) ?? [];
    list.push(check);
    byCategory.set(check.category, list);
  }

  let totalWeight = 0;
  let earned = 0;

  for (const [category, categoryChecks] of byCategory) {
    if (categoryChecks.length === 0) continue;
    const categoryEarned =
      categoryChecks.reduce((sum, c) => sum + STATUS_WEIGHTS[c.status], 0) /
      categoryChecks.length;
    breakdown[category] = Math.round(categoryEarned * 100);
    totalWeight += 1;
    earned += categoryEarned;
  }

  const score =
    totalWeight === 0 ? 0 : Math.round((earned / totalWeight) * 100);

  return { score, breakdown };
}

export function buildReadinessSummary(checks: SafeDemoReadinessCheck[]): {
  blockingFailures: string[];
  warnings: string[];
  nextFixes: string[];
} {
  const blockingFailures = checks
    .filter((c) => c.status === "fail")
    .map((c) => c.title);

  const warnings = checks
    .filter((c) => c.status === "warning")
    .map((c) => c.title);

  const nextFixes = checks
    .filter((c) => c.status === "fail" || c.status === "warning")
    .map((c) => c.details ?? c.title)
    .slice(0, 8);

  return { blockingFailures, warnings, nextFixes };
}
