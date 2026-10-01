/**
 * Shared axe pass used by both the unauthenticated accessibility specs and the
 * authenticated acceptance run.
 *
 * Only critical and serious violations fail. Minor and moderate findings are
 * printed so a reviewer can see them without a cosmetic contrast note blocking
 * an authorization scenario — the same threshold the public-surface specs
 * already used, kept in one place now that a populated screen is scanned too.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

const BLOCKING = new Set(["critical", "serious"]);

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

export async function expectNoBlockingAxeViolations(
  page: Page,
  label: string,
): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

  const blocking = results.violations.filter((v) => BLOCKING.has(v.impact ?? ""));
  const minor = results.violations.filter((v) => !BLOCKING.has(v.impact ?? ""));

  if (minor.length > 0) {
    console.log(
      `[a11y:minor] ${label}: ${minor
        .map((v) => `${v.id}(${v.impact}, ${v.nodes.length})`)
        .join(", ")}`,
    );
  }

  expect(
    blocking.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      targets: v.nodes.map((node) => node.target.join(" ")),
    })),
    `${label} blocking violations`,
  ).toEqual([]);
}
