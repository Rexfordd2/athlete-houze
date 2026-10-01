import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Post-claim Recruiting Board handoff contract.
 * Focused source + readiness guards for the owned board document path.
 */
function read(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("post-claim recruiting board handoff", () => {
  it("claim completion redirects to the exact owned session board URL", () => {
    const panel = read("src/components/football/FootballSaveBoardPanel.tsx");
    expect(panel).toContain(
      "`/dashboard/recruiting-board/board?session=${encodeURIComponent(plan.sessionId)}`",
    );
    expect(panel).toContain("/api/ownership/claim-save");
    expect(panel).toMatch(/router\.push\(/);
  });

  it("board document shell never loads Neon/engine on GET and keeps BoardPageClient cold", () => {
    const page = read("src/app/dashboard/recruiting-board/board/page.tsx");
    const client = read("src/components/recruiting-board/BoardPageClient.tsx");
    expect(page).toContain("BoardPageClient");
    expect(page).not.toMatch(
      /import .*from ["']@\/lib\/recruiting-board\/(owned-board|load-owned)/,
    );
    expect(page).not.toMatch(/getOwnedBoardFirstPaint|createExternalJob/);
    expect(client).toContain("ssr: false");
    expect(client).toContain("Loading Best 25 Board");
  });

  it("RecruitingBoardPage treats pending/running/failed without requiring targets", () => {
    const page = read("src/components/recruiting-board/RecruitingBoardPage.tsx");
    expect(page).toContain('data?.status === "failed"');
    expect(page).toContain("still building");
    expect(page).toContain("Retry from setup");
    expect(page).toContain("if (!data?.package) return []");
  });

  it("completed surface requires package but zero-target empty arrays stay safe", () => {
    const page = read("src/components/recruiting-board/RecruitingBoardPage.tsx");
    expect(page).toContain("best25Targets?.length ?? 0");
    expect(page).toContain("data?.package?.best25Targets ?? []");
  });

  it("board external-store snapshots are referentially stable (React #185 guard)", () => {
    const profile = read("src/lib/progressive-profile/profile-store-client.ts");
    const comparison = read(
      "src/lib/recruiting-board/school-comparison-selection-client.ts",
    );
    const opened = read("src/lib/recruiting-board/opened-sources-client.ts");
    const compareUi = read("src/components/recruiting-board/CompareTopSchools.tsx");

    expect(profile).toContain("profileSnapshotCache");
    expect(profile).toContain("serverSnapshotCache");
    expect(comparison).toContain("getComparisonSelectionSnapshot");
    expect(comparison).toContain("comparisonSnapshotCache");
    expect(opened).toContain("EMPTY_OPENED_SOURCE_IDS");
    expect(compareUi).toContain("getComparisonSelectionSnapshot");
    expect(compareUi).not.toContain("sanitizeComparisonSelectionIds(");
  });

  it("first-paint API remains a read-only GET surface", () => {
    const route = read("src/app/api/recruiting-board/[sessionId]/route.ts");
    expect(route).toMatch(/export async function GET/);
    expect(route).not.toMatch(/export async function POST/);
    expect(route).toContain("getOwnedBoardFirstPaintColdSafe");
  });

  it("document GET remains format-check only (read-only)", () => {
    const page = read("src/app/dashboard/recruiting-board/board/page.tsx");
    expect(page).toContain("isRecruitingSessionIdFormat");
    expect(page).toContain('redirect("/dashboard/recruiting-board")');
    expect(page).not.toMatch(/claimAnonymous|startBuild|createJob/i);
  });
});
