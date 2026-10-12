/**
 * Customer acceptance: a synthetic first-time athlete.
 *
 * Drives the real shared decision (`decideNextStep`) and the real card markup
 * (`EcosystemHandoffCard` through `renderToStaticMarkup`) so each claim is
 * checked against what the athlete would actually be shown, not against a
 * description of it.
 *
 * Two deliberate scope notes:
 *
 * - The `/dashboard` wiring is asserted structurally, by reading the route and
 *   component sources, the way `next-step/surface-consistency.test.ts` already
 *   does. Rendering the authenticated page needs Clerk and a database, and this
 *   repository has no environment for either.
 * - Viewport behaviour at 390 / 768 / 1440 is checked as a *layout contract* on
 *   the emitted markup: the specific properties whose absence causes horizontal
 *   overflow and unreachable controls at those widths. It is a static check, not
 *   a rendered browser measurement. The browser measurement lives in
 *   `e2e/retained-tools/ecosystem-handoff.spec.ts`.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EcosystemHandoffCard } from "@/components/ecosystem-handoff/EcosystemHandoffCard";
import { buildSourceConnectivity } from "@/lib/intelligence-spine/connectivity";
import { decideRecruitingNextAction } from "@/lib/recruiting-board/decide-recruiting-next-action";
import type {
  AthleteFacingWeeklyPackage,
  RecruitingTarget,
} from "@/lib/recruiting-board/types";
import { decideNextStep } from "@/lib/next-step/decide-next-step";
import { stepLeavesAthleteHouze } from "@/lib/next-step/types";
import { buildEcosystemHandoffs, primaryEligibleHandoff } from "./build-handoffs";
import { parseHandoffLaunchUrl } from "./launch-url";
import { selfReportCompletesHouzeWork, type EcosystemHandoff } from "./types";

function read(relative: string): string {
  return readFileSync(path.join(process.cwd(), relative), "utf8");
}

// ---------------------------------------------------------------------------
// The synthetic athlete
// ---------------------------------------------------------------------------

/**
 * Synthetic Athlete Zero: a real first-time athlete's starting state.
 *
 * No recruiting session, no linked report from any source, no NIL Roster
 * pairing, and a deployment that has configured no external product URL —
 * which is this repository's actual default.
 */
function firstTimeConnectivity() {
  return buildSourceConnectivity({
    sync: [],
    credentialsConfigured: true,
    nilRosterConfigured: true,
    connections: [],
  });
}

function firstTimeHandoffPlan() {
  return buildEcosystemHandoffs({
    connectivity: firstTimeConnectivity(),
    // Nothing configured. This is the default, not a special case.
    launchUrls: {},
    nilRoster: null,
  });
}

function makeTarget(): RecruitingTarget {
  return {
    id: "org-1-1",
    athleteId: "synthetic-zero",
    organizationId: "org-1",
    organizationName: "State University",
    opportunityLevel: "college_fcs",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "",
    nextAction: "Confirm the staff directory page.",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "Nearby FCS pathway",
    expansionTier: "nearby_fit",
    fitReason: "Strong regional fit",
    whyRecommended: "Matches FCS level near your region",
    riskWarning: "",
    reviewFlags: [],
  };
}

function makePackage(): AthleteFacingWeeklyPackage {
  return {
    parsedAt: "2026-09-20T12:00:00.000Z",
    best25Targets: [makeTarget()],
    additional75Targets: [],
    outreachDrafts: [
      {
        id: "draft-1",
        athleteId: "synthetic-zero",
        organizationName: "State University",
        draftSubject: "Introduction",
        draftBody: "Hello coach",
        followUpDays: 7,
        warnings: "",
        draftOnly: true,
      },
    ],
    missingProof: [],
    pathwaySummary: null,
  };
}

/** Day one: nothing saved at all. */
function dayOneRecruitingAction() {
  return decideRecruitingNextAction({ sessionId: null });
}

/**
 * Later the same week: the athlete finished Setup, built a board, confirmed
 * sources, personalized and sent a first message, and has no follow-up due. The
 * recruiting decision is now its steady-state suggestion.
 */
function steadyStateRecruitingAction() {
  const action = decideRecruitingNextAction({
    sessionId: "session-zero",
    status: "completed",
    package: makePackage(),
    verifications: [
      {
        targetId: "org-1-1",
        sourceUrl: "https://example.edu/football",
        verifiedAt: "2026-09-20T12:00:00.000Z",
      },
    ],
    verificationProgress: { total: 1, verified: 1, allVerified: true },
    targetStatusProgress: {
      total: 1,
      verified: 1,
      draftReady: 1,
      contactedManually: 1,
      followUpNeeded: 0,
      needsReview: 0,
    },
    personalizationComplete: true,
  });
  // Guard the fixture: a blocking action would defeat the test silently.
  expect(action.blocking).toBe(false);
  expect(action.actionKey).toBe("continue_outreach_wave");
  return action;
}

function nextStepFor(recruitingAction: ReturnType<typeof dayOneRecruitingAction>) {
  return decideNextStep({
    recruitingAction,
    sessionUnavailable: false,
    sprint: null,
    autopilotActions: [],
    externalTask: primaryEligibleHandoff(firstTimeHandoffPlan()),
    provenance: { kind: "deterministic_rules" },
    loadError: null,
  });
}

function renderCard(handoff: EcosystemHandoff): string {
  return renderToStaticMarkup(
    createElement(EcosystemHandoffCard, { handoff, canSelfReport: true }),
  );
}

/** The emphasized handoff Synthetic Athlete Zero actually reaches. */
function emphasizedHandoff(): EcosystemHandoff {
  const step = nextStepFor(steadyStateRecruitingAction()).step;
  expect(step, "a step exists").not.toBeNull();
  expect(step!.handoff, "the step carries a handoff").toBeTruthy();
  return step!.handoff!;
}

// ---------------------------------------------------------------------------
// 1. They start at /dashboard
// ---------------------------------------------------------------------------

describe("1. the athlete starts at /dashboard", () => {
  it("routes Home to the shared decision and the shared card", () => {
    const home = read("src/app/dashboard/page.tsx");
    expect(home).toMatch(/loadNextStep/);
    expect(home).toMatch(/AthleteOverviewHome/);
    expect(read("src/components/athlete-houze/AthleteOverviewHome.tsx")).toMatch(
      /NextStepCard/,
    );
  });

  it("renders an outbound task through the one handoff component", () => {
    const card = read("src/components/next-step/NextStepCard.tsx");
    expect(card).toMatch(/EcosystemHandoffCard/);
    expect(card).toMatch(/stepLeavesAthleteHouze/);
    // Not a second recommender: the step still comes from decideNextStep.
    expect(card).not.toMatch(/buildEcosystemHandoffs/);
  });

  it("builds the plan from the shared loader, so every surface agrees", () => {
    const loader = read("src/lib/next-step/load-next-step.ts");
    expect(loader).toMatch(/loadEcosystemHandoffPlan/);
    expect(loader).toMatch(/primaryEligibleHandoff/);
  });
});

// ---------------------------------------------------------------------------
// 2. One primary Next Step
// ---------------------------------------------------------------------------

describe("2. the athlete sees exactly one primary Next Step", () => {
  it("names one step on day one, and it is inside Athlete Houze", () => {
    const model = nextStepFor(dayOneRecruitingAction());
    expect(model.step).not.toBeNull();
    expect(model.step!.tier).toBe("recruiting_blocking");
    expect(model.step!.href).toMatch(/^\/dashboard/);
    // A first-time athlete is not sent out of the ecosystem home on day one.
    expect(stepLeavesAthleteHouze(model.step!)).toBe(false);
    expect(model.step!.handoff ?? null).toBeNull();
  });

  it("names one step in the steady state, and it is the outbound task", () => {
    const model = nextStepFor(steadyStateRecruitingAction());
    expect(model.step).not.toBeNull();
    expect(model.step!.tier).toBe("external_task");
    expect(stepLeavesAthleteHouze(model.step!)).toBe(true);
    expect(model.step!.handoff!.provider).toBe("gamespeed");
    expect(model.step!.handoff!.taskLabel).toBe("Run your GameSpeed baseline");
  });

  it("never lets an outbound task displace real work inside Athlete Houze", () => {
    // Blocking recruiting work wins.
    expect(nextStepFor(dayOneRecruitingAction()).step!.tier).toBe(
      "recruiting_blocking",
    );

    // A saved due Autopilot action wins over the same outbound task.
    const withSavedWork = decideNextStep({
      recruitingAction: steadyStateRecruitingAction(),
      sessionUnavailable: false,
      sprint: null,
      autopilotActions: [
        {
          id: "action-zero",
          athleteId: "synthetic-zero",
          actionKey: "training_mission",
          title: "Complete today's training mission",
          description: "Three sets of the prescribed movement.",
          whyItMatters: "Consistency compounds.",
          expectedOutcome: "Session logged",
          dueDate: new Date("2026-09-21T12:00:00Z"),
          status: "todo",
          priority: "medium",
        } as never,
      ],
      externalTask: primaryEligibleHandoff(firstTimeHandoffPlan()),
      provenance: { kind: "deterministic_rules" },
      loadError: null,
    });
    expect(withSavedWork.step!.tier).toBe("autopilot_due");
  });
});

// ---------------------------------------------------------------------------
// 3. They understand the task before leaving
// ---------------------------------------------------------------------------

describe("3. the athlete understands the task before leaving", () => {
  const handoff = emphasizedHandoff();
  const markup = renderCard(handoff);

  it("names the product, the task, and that the task is outside Athlete Houze", () => {
    expect(markup).toContain("GameSpeed");
    expect(markup).toContain("Run your GameSpeed baseline");
    expect(markup).toMatch(/outside Athlete Houze/);
  });

  it("answers all five questions in the rendered card", () => {
    expect(markup, "why this now").toContain("Why this now");
    expect(markup).toContain(handoff.reason);
    expect(markup, "done when").toContain("Done when");
    expect(markup).toContain(handoff.completionDefinition);
    expect(markup, "connection").toContain("Connection");
    expect(markup, "what comes back").toContain(
      "What comes back to Athlete Houze",
    );
    expect(markup).toContain(handoff.syncExplanation);
    expect(markup, "how to return").toContain("How you get back");
    expect(markup).toContain(handoff.returnInstruction);
  });

  it("puts every answer above the control that takes the athlete away", () => {
    const launchable = renderCard({
      ...handoff,
      launchUrl: "https://gamespeed.example.com/baseline",
      manualFallback: null,
      returnBehavior: "new_tab_houze_stays_open",
      returnInstruction:
        "Open task opens GameSpeed in a new tab. Athlete Houze stays open in this tab — switch back to it when you are done.",
    });
    const openIndex = launchable.indexOf("Open task<");
    expect(openIndex, "the card offers Open task").toBeGreaterThan(-1);
    for (const answer of [
      "Why this now",
      "Done when",
      "Connection",
      "What comes back to Athlete Houze",
      "How you get back",
    ]) {
      expect(
        launchable.indexOf(answer),
        `${answer} is read before Open task`,
      ).toBeLessThan(openIndex);
    }
  });

  it("opens an external task in a new tab with no referrer leak", () => {
    const launchable = renderCard({
      ...handoff,
      launchUrl: "https://gamespeed.example.com/baseline",
      manualFallback: null,
    });
    expect(launchable).toMatch(/target="_blank"/);
    expect(launchable).toMatch(/rel="noopener noreferrer"/);
  });
});

// ---------------------------------------------------------------------------
// 4. Accurate sync status
// ---------------------------------------------------------------------------

describe("4. the athlete sees accurate sync status", () => {
  it("shows Not connected and says nothing comes back, because nothing has", () => {
    const handoff = emphasizedHandoff();
    expect(handoff.connectionStatus).toBe("not_connected");
    const markup = renderCard(handoff);
    expect(markup).toContain("Not connected");
    expect(markup).not.toMatch(/>Connected</);
    expect(markup).toMatch(/nothing comes back automatically/i);
    expect(markup).not.toMatch(/your scores will sync|results will sync/i);
  });

  it("matches the spine's own verdict for this athlete exactly", () => {
    const spine = firstTimeConnectivity().find(
      (source) => source.sourceApp === "gamespeed",
    )!;
    expect(spine.status).toBe("Not connected");
    expect(emphasizedHandoff().connectionDetail).toBe(spine.reason);
  });
});

// ---------------------------------------------------------------------------
// 5. They can return
// ---------------------------------------------------------------------------

describe("5. the athlete can return to Athlete Houze", () => {
  it("states plainly that they are not leaving when there is no link", () => {
    const handoff = emphasizedHandoff();
    expect(handoff.returnBehavior).toBe("manual_return_no_link_available");
    expect(renderCard(handoff)).toMatch(/You are not leaving Athlete Houze/);
  });

  it("keeps Athlete Houze open in this tab when there is a link", () => {
    const markup = renderCard({
      ...emphasizedHandoff(),
      launchUrl: "https://gamespeed.example.com/baseline",
      manualFallback: null,
      returnBehavior: "new_tab_houze_stays_open",
      returnInstruction:
        "Open task opens GameSpeed in a new tab. Athlete Houze stays open in this tab — switch back to it when you are done.",
    });
    expect(markup).toMatch(/Athlete Houze stays open in this tab/);
  });
});

// ---------------------------------------------------------------------------
// 6. Returning does not falsely complete anything
// ---------------------------------------------------------------------------

describe("6. returning does not falsely complete the next action", () => {
  it("keeps naming the same step after the athlete returns", () => {
    const before = nextStepFor(steadyStateRecruitingAction());
    // Returning is a navigation fact. No input to the decision changed.
    const after = nextStepFor(steadyStateRecruitingAction());
    expect(after.step!.id).toBe(before.step!.id);
    expect(after.step!.tier).toBe("external_task");
  });

  it("keeps naming the same step after the athlete self-reports finishing", () => {
    const handoff = emphasizedHandoff();
    expect(selfReportCompletesHouzeWork(handoff)).toBe(false);

    // A self report changes nothing the decision reads. Only a linked result
    // would, and that arrives through the spine, not through this button.
    const stillOutstanding = nextStepFor(steadyStateRecruitingAction());
    expect(stillOutstanding.step!.handoff!.id).toBe(handoff.id);
  });

  it("replaces the baseline with one movement assessment once a fresh round exists", () => {
    const withResult = buildEcosystemHandoffs({
      connectivity: buildSourceConnectivity({
        sync: [
          {
            sourceApp: "gamespeed",
            reportCount: 1,
            lastSuccessAt: "2026-09-21T00:00:00.000Z",
            stale: false,
          },
        ],
        credentialsConfigured: true,
        nilRosterConfigured: true,
        connections: [],
      }),
      launchUrls: {},
      nilRoster: null,
    });
    const next = primaryEligibleHandoff(withResult);
    expect(next!.provider).toBe("vanta");
    expect(next!.taskType).toBe("assessment_activity");
    expect(
      withResult.suppressed.find((item) => item.provider === "gamespeed")?.reason,
    ).toBe("already_done");
    expect(selfReportCompletesHouzeWork(next!)).toBe(false);
  });

  it("labels a self report as a self report, not as a delivered result", () => {
    expect(emphasizedHandoff().completionEvidence).toBe(
      "athlete_self_report_only",
    );
    const source = read(
      "src/components/ecosystem-handoff/EcosystemHandoffCard.tsx",
    );
    expect(source).toMatch(/not\s*\n?\s*confirmation that a result arrived/);
    expect(source).toMatch(/selfReportCompletesHouzeWork/);
  });
});

// ---------------------------------------------------------------------------
// 7. Unavailable integration produces a useful manual fallback
// ---------------------------------------------------------------------------

describe("7. an unavailable integration produces a useful manual fallback", () => {
  const handoff = emphasizedHandoff();
  const markup = renderCard(handoff);

  it("offers no link and no dead control", () => {
    expect(handoff.launchUrl).toBeNull();
    expect(markup).not.toMatch(/Open task/);
    expect(markup).not.toMatch(/<a\s/);
    expect(markup).not.toMatch(/href=/);
  });

  it("tells the athlete what to do instead, and it is actionable", () => {
    expect(markup).toMatch(/data-handoff-manual-fallback="true"/);
    expect(markup).toMatch(/No link available/i);
    expect(markup).toContain(handoff.manualFallback);
    // Useful, not a shrug: a device, an action, and what to do with the result.
    expect(handoff.manualFallback).toMatch(/your own device/i);
    expect(handoff.manualFallback).toMatch(/write your score down/i);
  });

  it("still leaves the task completable and the athlete oriented", () => {
    expect(markup).toMatch(/data-handoff-self-report="true"/);
    expect(markup).toContain(handoff.completionDefinition);
  });
});

// ---------------------------------------------------------------------------
// 8. NIL Base never appears as a generic app
// ---------------------------------------------------------------------------

describe("8. NIL Base never appears as a generic app to explore", () => {
  it("produces no NIL Base card for this athlete", () => {
    const plan = firstTimeHandoffPlan();
    expect(plan.handoffs.some((item) => item.provider === "nil_base")).toBe(false);
    expect(
      plan.suppressed.find((item) => item.provider === "nil_base")?.reason,
    ).toBe("no_concrete_activity");
  });

  it("does not mention NIL Base anywhere on the emphasized card", () => {
    expect(renderCard(emphasizedHandoff())).not.toMatch(/NIL Base/i);
  });

  it("rejects the NIL Base home even when an operator configures it", () => {
    const plan = buildEcosystemHandoffs({
      connectivity: firstTimeConnectivity(),
      launchUrls: {
        // Already filtered by resolveHandoffLaunchUrls; proven directly below.
        nil_base: undefined,
      },
      nilBaseTask: {
        taskLabel: "Upload your signed disclosure",
        reason: "Your school asked for it before the campaign starts.",
        completionDefinition: "NIL Base shows the disclosure as received.",
      },
    });
    expect(plan.handoffs.some((item) => item.provider === "nil_base")).toBe(false);
    expect(
      plan.suppressed.find((item) => item.provider === "nil_base")?.reason,
    ).toBe("no_specific_task_url");

    expect(
      parseHandoffLaunchUrl("https://nilbase.example.com", "nil_base"),
    ).toMatchObject({ ok: false, reason: "path_not_specific" });
  });

  it("is never eligible to be the emphasized next step", () => {
    const plan = buildEcosystemHandoffs({
      connectivity: firstTimeConnectivity(),
      launchUrls: { nil_base: "https://nilbase.example.com/athlete/tasks/w-9" },
      nilBaseTask: {
        taskLabel: "Upload your signed disclosure",
        reason: "Your school asked for it before the campaign starts.",
        completionDefinition: "NIL Base shows the disclosure as received.",
      },
    });
    const nilBase = plan.handoffs.find((item) => item.provider === "nil_base");
    expect(nilBase, "a specific portal task may exist").toBeDefined();
    expect(nilBase!.taskType).toBe("portal_task");
    expect(primaryEligibleHandoff(plan)!.provider).toBe("gamespeed");
  });
});

// ---------------------------------------------------------------------------
// Viewport layout contract: 390 / 768 / 1440
// ---------------------------------------------------------------------------

/**
 * Static layout contract, not a browser measurement.
 *
 * Each assertion targets a property whose absence is what actually breaks these
 * three widths: a fixed width or an unwrapped row causes horizontal overflow at
 * 390, an unbreakable long string causes it at any width, and a control under
 * 44px is not reliably tappable on a 390-wide touch screen. The rendered
 * measurement is in `e2e/retained-tools/ecosystem-handoff.spec.ts`.
 */
describe("layout contract at 390 / 768 / 1440", () => {
  const withLink = renderCard({
    ...emphasizedHandoff(),
    launchUrl: "https://gamespeed.example.com/baseline",
    manualFallback: null,
  });
  const withFallback = renderCard(emphasizedHandoff());

  for (const [label, markup] of [
    ["launchable", withLink],
    ["manual fallback", withFallback],
  ] as const) {
    it(`declares no fixed width in the ${label} card`, () => {
      // A px width, a viewport width, or a min-width is how 390 overflows.
      expect(markup).not.toMatch(/\bw-\[\d/);
      expect(markup).not.toMatch(/\bmin-w-\[\d/);
      expect(markup).not.toMatch(/\bw-screen\b/);
      expect(markup).not.toMatch(/style="[^"]*width/);
    });

    it(`wraps its control row in the ${label} card`, () => {
      expect(markup).toMatch(/flex flex-wrap items-center gap-3/);
    });

    it(`allows long values to break in the ${label} card`, () => {
      expect(markup).toMatch(/break-words/);
      expect(markup).not.toMatch(/whitespace-nowrap/);
      expect(markup).toMatch(/overflow-hidden/);
    });

    it(`keeps every control tappable at 390 in the ${label} card`, () => {
      const controls = markup.match(/class="[^"]*(?:inline-flex)[^"]*"/g) ?? [];
      expect(controls.length).toBeGreaterThan(0);
      for (const control of controls) {
        expect(control, control).toMatch(/min-h-11/);
      }
    });

    it(`scales its type from 390 up to 1440 in the ${label} card`, () => {
      // A responsive step exists rather than one size fixed for desktop.
      expect(markup).toMatch(/\bsm:/);
    });
  }
});
