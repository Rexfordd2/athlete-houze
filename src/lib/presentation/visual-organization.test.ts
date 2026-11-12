import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkInTriggerReason } from "@/lib/support-team/family-summary";

function read(relative: string): string {
  return readFileSync(path.join(process.cwd(), relative), "utf8");
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(path.join(process.cwd(), dir))) {
    const relative = path.join(dir, entry);
    if (statSync(path.join(process.cwd(), relative)).isDirectory()) {
      walk(relative, out);
      continue;
    }
    if (relative.endsWith(".tsx")) out.push(relative);
  }
  return out;
}

const COMPONENT_FILES = walk("src/components");

/**
 * Work package 6: visual organization of the retained tools.
 *
 * The parts that need a browser — clipping, real target boxes at each width,
 * 200% zoom — are measured in `e2e/a11y/retained-tools.spec.ts` and
 * `scripts/measure-overflow.ts`, which walk the rendered boxes rather than
 * asking `documentElement.scrollWidth` a question the global
 * `body { overflow-x: hidden }` guarantees a clean answer to. What is pinned
 * here is the part a rendered check cannot reach without an authenticated
 * fixture: the intended reading order of each surface, and the copy and target
 * sizes those surfaces ship with.
 */
describe("reduced motion is honored for everyone, not per component", () => {
  const css = read("src/app/globals.css");

  it("collapses animation and transition durations under the preference", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(css).toMatch(/animation-duration: 0\.01ms !important/);
    expect(css).toMatch(/transition-duration: 0\.01ms !important/);
  });

  it("asks for the preference wherever motion is driven by JavaScript", () => {
    // A stylesheet cannot stop a spring that writes inline transforms.
    for (const file of [
      "src/components/ui/GlowButton.tsx",
      "src/components/investor/InvestorDeckViewer.tsx",
    ]) {
      const source = read(file);
      expect(source, file).toContain("useReducedMotion");
      expect(source, file).toMatch(/reducedMotion/);
    }
  });
});

describe("touch targets", () => {
  it("ships no control that opts into a height under 44px", () => {
    // `min-h-0` is a flex sizing utility, not a control height, so it is not
    // one of these; `min-h-1` through `min-h-10` all land short of 44px.
    const offenders = COMPONENT_FILES.filter((file) =>
      /\bmin-h-(?:[1-9]|10)\b/.test(read(file)),
    );
    expect(offenders, "components pinning a control under min-h-11").toEqual([]);
  });

  it("gives the shared dashboard chrome real targets", () => {
    const chrome = read("src/components/athlete-houze/DashboardChrome.tsx");
    const header = read("src/components/athlete-houze/DashboardHeader.tsx");

    // The footer links are standalone, not links inside a sentence.
    expect(chrome).toMatch(/min-h-11/);
    // The monogram was an 8x8 hit area in both headers.
    expect(chrome).toMatch(/h-11 w-11/);
    expect(header).toMatch(/h-11 w-11/);
    expect(header).toContain("useHasHydrated");
    expect(header).not.toMatch(/<UserButton[\s\S]*\/>\s*<HeaderSignOut/);
  });
});

describe("customer copy carries no internal identifiers", () => {
  it("explains an open support request instead of naming its trigger", () => {
    const board = read("src/components/support-team/ParentCoachBoard.tsx");
    expect(board).not.toContain('triggerKey.replaceAll("_", " ")');
    expect(checkInTriggerReason("trainer_recovery_floor")).toBe(
      "Recovery is limiting training right now",
    );
  });

  it("keeps invitation token fragments off the roster", () => {
    const members = read("src/components/support-team/SupportMembersPanel.tsx");
    expect(members).not.toMatch(/token \{invite\.tokenPrefix\}/);
  });

  it("drops internal product vocabulary from the passport panels", () => {
    const assessment = read("src/components/passport/AssessmentReportPanel.tsx");
    expect(assessment).not.toMatch(/wedge/i);
  });

  it("names the momentum dimensions instead of printing their keys", () => {
    const intelligence = read("src/components/dashboard/IntelligenceDashboard.tsx");
    expect(intelligence).toContain("MOMENTUM_DIMENSION_LABELS");
    expect(intelligence).not.toMatch(/deterministic and bounded/);
  });
});

describe("each surface leads with the thing it exists for", () => {
  it("puts the Intelligence action under its finding, with missing proof tucked away", () => {
    const source = read("src/components/dashboard/IntelligenceDashboard.tsx");
    const finding = source.indexOf('id="brief-heading"');
    const action = source.indexOf('id="autopilot-heading"');
    const missing = source.indexOf("Missing proof (");
    expect(finding).toBeGreaterThan(-1);
    expect(action).toBeGreaterThan(finding);
    expect(missing).toBeGreaterThan(action);
    expect(source).toMatch(/<details[\s\S]*Missing proof \(/);
  });

  it("offers Edit and Sharing beside the passport preview, not only in the tab row", () => {
    const source = read("src/components/passport/PassportWorkspace.tsx");
    const preview = source.indexOf("<PassportPreview");
    const edit = source.indexOf('passportTabHref("edit")');
    expect(edit).toBeGreaterThan(-1);
    expect(edit).toBeLessThan(preview);
  });

  it("reports momentum in units and says what window produced it", () => {
    const source = read("src/components/dashboard/IntelligenceDashboard.tsx");
    expect(source).toMatch(/\/100/);
    expect(source).toMatch(/freshnessDays/);
  });

  it("calls the graph trend what it counts rather than implying improvement", () => {
    const source = read("src/components/dashboard/IntelligenceDashboard.tsx");
    expect(source).not.toMatch(/trending \$\{node\.trend\}/);
    expect(source).toContain("recordFlowLabel");
  });
});

describe("empty states stay empty instead of scoring zero", () => {
  it("shows no readiness number until a draft has been scored", () => {
    const workspace = read("src/components/passport/PassportWorkspace.tsx");
    const panel = read("src/components/passport/PassportReadinessScore.tsx");
    expect(workspace).not.toMatch(/overallScore \?\? 0/);
    expect(workspace).toMatch(/overallScore \?\? null/);
    expect(panel).toMatch(/readinessScore: number \| null/);
    expect(panel).toContain("Not scored yet");
  });
});
