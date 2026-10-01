/**
 * Board document shell CPU / Neon-free regression tests.
 * Guards Worker Error 1102 on authenticated
 * `/dashboard/recruiting-board/board?session=…` document GET.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isBoardDocumentPath } from "@/components/athlete-houze/DashboardChrome";
import { isBoardDocumentPathname } from "@/lib/navigation/workspace-path-header";

function read(rel: string) {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

function stripComments(source: string) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
}

describe("board document shell CPU contract", () => {
  it("1. board document GET performs zero Neon / ownership / engine work", () => {
    const page = stripComments(
      read("src/app/dashboard/recruiting-board/board/page.tsx"),
    );
    const client = stripComments(
      read("src/components/recruiting-board/BoardPageClient.tsx"),
    );
    const chrome = stripComments(
      read("src/components/athlete-houze/DashboardChrome.tsx"),
    );
    for (const source of [page, client, chrome]) {
      expect(source).not.toMatch(/getDb|getWorkerNeonSql|drizzle|from\s+["']@\/db/);
      expect(source).not.toMatch(
        /requirePageSessionAccess|getOwnershipStore|requireOwned/,
      );
      expect(source).not.toMatch(/sync-external-engine|recruiting-engine/);
      expect(source).not.toMatch(
        /loadOwnedBoard|getOwnedBoardFirstPaint|gateOwnedBoard/,
      );
    }
  });

  it("2. document shell renders without board data repositories", () => {
    const page = stripComments(
      read("src/app/dashboard/recruiting-board/board/page.tsx"),
    );
    expect(page).toContain("BoardPageClient");
    expect(page).toContain("isRecruitingSessionIdFormat");
    expect(page).not.toMatch(/RecruitingBoardPage/);
    const client = read("src/components/recruiting-board/BoardPageClient.tsx");
    expect(client).toContain('ssr: false');
    expect(client).toContain("Loading Best 25 Board");
  });

  it("3. board path uses minimal chrome without the tool sidebar", () => {
    const layout = stripComments(read("src/app/dashboard/layout.tsx"));
    const chrome = read("src/components/athlete-houze/DashboardChrome.tsx");
    expect(layout).toContain("DashboardChrome");
    expect(layout).not.toContain("AthleteToolSidebar");
    expect(layout).not.toContain("AthleteToolDrawer");
    expect(chrome).toContain("MinimalBoardDocumentHeader");
    expect(chrome).toContain("isBoardDocumentPath");
    expect(chrome).toMatch(/pathname === ["']\/dashboard\/recruiting-board\/board["']/);
    // Full header (with product nav) only on non-board dashboard routes.
    expect(chrome).toContain("DashboardHeader");
    expect(chrome).toContain("boardDocument");
  });

  it("4. ownership remains on first-paint API", () => {
    const route = stripComments(
      read("src/app/api/recruiting-board/[sessionId]/route.ts"),
    );
    expect(route).toContain("getOwnedBoardFirstPaintColdSafe");
    const page = stripComments(
      read("src/app/dashboard/recruiting-board/board/page.tsx"),
    );
    expect(page).not.toMatch(/requirePageSessionAccess|canReadAthleteResource/);
  });

  it("5. invalid session format redirects safely without Neon", () => {
    const page = stripComments(
      read("src/app/dashboard/recruiting-board/board/page.tsx"),
    );
    expect(page).toContain("isRecruitingSessionIdFormat");
    expect(page).toContain('redirect("/dashboard/recruiting-board")');
  });

  it("6. expensive overview private links disable prefetch", () => {
    const overview = read(
      "src/components/athlete-houze/AthleteOverviewHome.tsx",
    );
    const prefetchFalse = overview.match(/prefetch=\{false\}/g)?.length ?? 0;
    const linkCount = overview.match(/<Link\b/g)?.length ?? 0;
    expect(prefetchFalse).toBe(linkCount);
    expect(prefetchFalse).toBeGreaterThanOrEqual(3);
    // Home links to the action it is recommending, not to a copy of the menu.
    expect(overview).toContain("RECRUITING_FITMAP_PATH");
    expect(overview).not.toContain("MODULE_LINKS");
  });

  it("7. athlete + recruiting nav keep prefetch disabled", () => {
    const athleteNav = read(
      "src/components/athlete-houze/AthleteToolNav.tsx",
    );
    const boardNav = read(
      "src/components/recruiting-board/RecruitingBoardNav.tsx",
    );
    expect(athleteNav.match(/prefetch=\{false\}/g)?.length ?? 0).toBeGreaterThanOrEqual(
      1,
    );
    expect(boardNav.match(/prefetch=\{false\}/g)?.length ?? 0).toBeGreaterThanOrEqual(
      2,
    );
  });

  it("3b. layout skips workspace-context resolution on the board document", () => {
    /*
     * The shell now resolves an authorized capability projection so the menu
     * cannot advertise denied destinations. That is bounded database work and
     * must not land on this document GET, which authorizes on the first-paint
     * API after hydration instead.
     */
    const context = stripComments(
      read("src/lib/athlete-houze/workspace-context.ts"),
    );
    expect(context).toContain("isBoardDocumentPathname(pathname)) return null");
    // The path arrives as a middleware header; layouts cannot read pathname.
    expect(context).toContain("WORKSPACE_PATH_HEADER");
    expect(
      context.indexOf("isBoardDocumentPathname(pathname)) return null"),
    ).toBeLessThan(context.indexOf("await resolveWorkspaceContext()"));

    const helper = read("src/lib/navigation/workspace-path-header.ts");
    expect(isBoardDocumentPathname("/dashboard/recruiting-board/board")).toBe(true);
    expect(isBoardDocumentPathname("/dashboard/recruiting-board")).toBe(false);
    // Edge-runtime import: the header module must stay dependency-free.
    expect(helper).not.toContain("import ");
  });

  it("8. board path helper distinguishes document shell", () => {
    expect(isBoardDocumentPath("/dashboard/recruiting-board/board")).toBe(true);
    expect(isBoardDocumentPath("/dashboard/recruiting-board")).toBe(false);
    expect(isBoardDocumentPath("/dashboard")).toBe(false);
    expect(isBoardDocumentPath(null)).toBe(false);
  });

  it("9. dashboard chrome footer disables prefetch on board-adjacent layout", () => {
    const chrome = read("src/components/athlete-houze/DashboardChrome.tsx");

    /*
     * Asserted per link rather than by counting occurrences: the footer links
     * are rendered from one mapped element, so a count would drop as the
     * markup is tidied even while every link still opts out. Every `<Link`
     * here has to carry `prefetch={false}` or the board document pays for a
     * prefetch it cannot afford.
     */
    const links = chrome.match(/<Link\b[\s\S]*?>/g) ?? [];
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link, "chrome link without prefetch={false}").toMatch(
        /prefetch=\{false\}/,
      );
    }
  });

  it("10. document path does not serialize private board props", () => {
    const page = stripComments(
      read("src/app/dashboard/recruiting-board/board/page.tsx"),
    );
    const client = stripComments(
      read("src/components/recruiting-board/BoardPageClient.tsx"),
    );
    for (const source of [page, client]) {
      expect(source).not.toMatch(/best25Targets|intakeSnapshot|packageSummary/);
      expect(source).not.toMatch(/clerkSubject|email|parent_phone/);
    }
  });
});
