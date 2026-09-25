/**
 * First-time athlete wayfinding, rendered to HTML.
 *
 * These render the real components so the assertions are about what an
 * athlete actually receives: one primary action on Home, athlete-safe public
 * navigation, and a retired `/experience` that offers an account instead of
 * the old session-only Command Center.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AthleteOverviewHome } from "@/components/athlete-houze/AthleteOverviewHome";
import { ExperienceTransitionPage } from "@/components/athlete-houze/ExperienceTransitionPage";
import { ProductChrome } from "@/components/athlete-houze/ProductChrome";
import { SystemNav } from "@/components/athlete-houze/SystemNav";
import { buildAthleteOverviewModel } from "@/lib/athlete-experience";
import {
  ATHLETE_WORKSPACE_TRANSITION_HEADLINE,
  PRIVATE_SAVING_AVAILABLE_COPY,
  PRIVATE_SAVING_PAUSED_COPY,
} from "@/lib/athlete-houze/athlete-workspace-copy";
import { decideNextStep } from "@/lib/next-step/decide-next-step";
import { buildStartHereView } from "@/lib/next-step/start-here";
import type { NextStepModel } from "@/lib/next-step/types";
import { decideRecruitingNextAction } from "@/lib/recruiting-board/decide-recruiting-next-action";

/** Hrefs an athlete-facing surface must never offer. */
const NON_ATHLETE_HREF =
  /href="\/(investor-deck|investor-package|investors|founder|dashboard\/demand-crm|dashboard\/demo|dashboard\/deployment|dashboard\/gtm-proof|dashboard\/pilot-proof|demo\/walkthrough|portfolio-preview|ecosystem-demo|experience)(["/?#])/;

const NON_ATHLETE_LABEL =
  />(Investor experience|Investors|Investor Deck|Founder Tools|Walkthrough|Portfolio Preview|Enter experience)</;

function count(html: string, needle: RegExp): number {
  return html.match(new RegExp(needle.source, "g"))?.length ?? 0;
}

function homeHtml(input: {
  sessionId: string | null;
  status?: "pending" | "completed";
  hasBoardSession: boolean;
}) {
  const recruitingAction = decideRecruitingNextAction({
    sessionId: input.sessionId,
    status: input.status,
  });
  const nextStep: NextStepModel = decideNextStep({
    recruitingAction,
    sessionUnavailable: false,
    sprint: null,
    autopilotActions: [],
    provenance: { kind: "unrecorded" },
    loadError: null,
  });
  const model = buildAthleteOverviewModel({
    athleteDisplayName: "Test Athlete",
    primaryAction: recruitingAction,
    readyChecklist: [],
    sessionId: input.sessionId,
    package: null,
    loadError: null,
  });
  const startHere = buildStartHereView({
    model: nextStep,
    hasBoardSession: input.hasBoardSession,
    savedActionCount: 0,
  });
  return renderToStaticMarkup(
    createElement(AthleteOverviewHome, {
      model,
      nextStep,
      canWrite: true,
      startHere,
    }),
  );
}

describe("first authenticated Home", () => {
  const html = homeHtml({ sessionId: null, hasBoardSession: false });

  it("shows Start here with the three stages", () => {
    expect(html).toContain('data-first-run="true"');
    expect(html).toContain("Start here");
    expect(html).toContain("Build your Athlete Graph");
    expect(html).toContain("Add and verify your proof");
    expect(html).toContain("Build your recruiting action plan");
  });

  it("has exactly one visually primary action", () => {
    expect(count(html, /data-primary-action="true"/)).toBe(1);
    expect(count(html, /data-next-step-id=/)).toBe(1);
    expect(count(html, /aria-current="step"/)).toBe(1);
  });

  it("the Start Here path has no competing controls", () => {
    const path = html.slice(
      html.indexOf('data-start-here="true"'),
      html.indexOf("data-next-step-id="),
    );
    expect(path).not.toMatch(/<a\s|<button/);
  });

  it("the card carries Do this next, why, effort, Done when, and what happens after", () => {
    expect(html).toContain("Do this next");
    expect(html).toContain("Why it matters:");
    expect(html).toContain("Estimated effort: 5 minutes");
    expect(html).toContain("Done when: Your position, graduation year");
    expect(html).not.toContain("Also queued");
    expect(html).toContain("After this:");
  });
});

describe("returning athlete Home", () => {
  const html = homeHtml({
    sessionId: "11111111-1111-4111-8111-111111111111",
    status: "pending",
    hasBoardSession: true,
  });

  it("shows the current next action, not the first-run welcome", () => {
    expect(html).toContain('data-first-run="false"');
    expect(html).toContain("Your path");
    expect(html).not.toContain("Welcome to your private athlete workspace");
    expect(html).toContain('data-next-step-id="recruiting:board_not_built"');
    expect(count(html, /data-primary-action="true"/)).toBe(1);
  });
});

describe("athlete-facing public navigation", () => {
  it("ProductChrome header and footer exclude investor, founder, operator, and demo-only surfaces", () => {
    const html = renderToStaticMarkup(
      createElement(ProductChrome, null, createElement("p", null, "body")),
    );
    expect(html).toContain('data-athlete-public-nav="header"');
    expect(html).toContain('data-athlete-public-nav="footer"');
    expect(html).not.toMatch(NON_ATHLETE_HREF);
    expect(html).not.toMatch(NON_ATHLETE_LABEL);
    for (const label of [
      "What Athlete Houze Does",
      "Opportunity Scan",
      "Create account",
      "Sign in",
      "Privacy",
      "Terms",
    ]) {
      expect(html, label).toContain(`>${label}<`);
    }
  });

  it("PageShell's athlete nav is athlete-safe; the investor audience keeps its links", () => {
    const athlete = renderToStaticMarkup(createElement(SystemNav, null));
    expect(athlete).not.toMatch(NON_ATHLETE_HREF);
    expect(athlete).not.toMatch(NON_ATHLETE_LABEL);
    expect(athlete).toContain(">Create Account<");
    expect(athlete).toContain(">Sign In<");

    const investor = renderToStaticMarkup(
      createElement(SystemNav, { audience: "investor" }),
    );
    expect(investor).toContain('href="/investor-package"');
  });
});

describe("retired /experience", () => {
  it("offers an account, not the session Command Center", () => {
    const html = renderToStaticMarkup(
      createElement(ExperienceTransitionPage, { privateSavingEnabled: true }),
    );
    expect(html).toContain(ATHLETE_WORKSPACE_TRANSITION_HEADLINE);
    expect(html).toMatch(/data-primary-action="true"[^>]*>Create Athlete Account</);
    expect(html).toMatch(/href="\/sign-up"/);
    expect(html).toMatch(/href="\/sign-in"[^>]*>Sign In</);
    expect(html).toContain(">Explore the public demo<");
    expect(html).not.toMatch(/Command Center|Session Command/);
    expect(count(html, /data-primary-action="true"/)).toBe(1);
  });

  it("states private saving from the gate and keeps sharing separate", () => {
    const open = renderToStaticMarkup(
      createElement(ExperienceTransitionPage, { privateSavingEnabled: true }),
    );
    const paused = renderToStaticMarkup(
      createElement(ExperienceTransitionPage, { privateSavingEnabled: false }),
    );
    expect(open).toContain(PRIVATE_SAVING_AVAILABLE_COPY);
    expect(paused).toContain(PRIVATE_SAVING_PAUSED_COPY);
    for (const html of [open, paused]) {
      expect(html).toContain("Sharing is separate");
      expect(html).not.toMatch(/public profile is live|shared with coaches automatically/i);
    }
  });
});
