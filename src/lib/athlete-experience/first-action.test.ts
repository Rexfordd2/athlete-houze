import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AthleteOverviewHome } from "@/components/athlete-houze/AthleteOverviewHome";
import type { AthleteOverviewModel } from "@/lib/athlete-experience";
import type { NextStepModel } from "@/lib/next-step/types";
import { homeShowsSingleFirstAction } from "./first-action";

const firstVisit = {
  recruitingActionKey: "incomplete_profile" as const,
  loadError: null,
  awaitingCount: 0,
  hasSavedAutopilotAction: false,
  hasServiceCase: false,
  emphasizedStepId: "recruiting:incomplete_profile",
};

describe("homeShowsSingleFirstAction", () => {
  it("shows one action before a profile or board exists", () => {
    expect(homeShowsSingleFirstAction(firstVisit)).toBe(true);
    expect(
      homeShowsSingleFirstAction({
        ...firstVisit,
        recruitingActionKey: "board_not_built",
        emphasizedStepId: "recruiting:board_not_built",
      }),
    ).toBe(true);
  });

  it("keeps the queue when saved work could not be loaded", () => {
    expect(
      homeShowsSingleFirstAction({
        ...firstVisit,
        recruitingActionKey: "invalid_session",
        emphasizedStepId: "recruiting:invalid_session",
        loadError: "Your recruiting board could not be loaded. Your saved work is unchanged.",
      }),
    ).toBe(false);
  });

  it("keeps the queue once the athlete has work, a case, or a reviewer", () => {
    expect(
      homeShowsSingleFirstAction({
        ...firstVisit,
        recruitingActionKey: "sources_need_verification",
        emphasizedStepId: "recruiting:sources_need_verification",
      }),
    ).toBe(false);
    expect(homeShowsSingleFirstAction({ ...firstVisit, hasSavedAutopilotAction: true })).toBe(
      false,
    );
    expect(homeShowsSingleFirstAction({ ...firstVisit, hasServiceCase: true })).toBe(false);
    expect(homeShowsSingleFirstAction({ ...firstVisit, awaitingCount: 1 })).toBe(false);
  });

  it("renders one Start here action, and keeps the queue on a return visit", () => {
    const model: AthleteOverviewModel = {
      athleteDisplayName: "Synthetic Athlete",
      recruitingStage: "Getting started",
      whatMattersNow: "Finish your athlete recruiting profile",
      whyItMatters: "Position and class year are required before a board can be built.",
      primaryActions: [
        {
          id: "primary-incomplete_profile",
          priority: "primary",
          title: "Finish your athlete recruiting profile",
          owner: "athlete",
          reason: "Required before a board.",
          linkedSchoolOrJourneyDomain: null,
          dueDate: null,
          evidenceRequired: "Saved profile",
          completed: false,
          barrier: null,
          href: "/dashboard/recruiting-board",
        },
        {
          id: "tracker-day1",
          priority: "primary",
          title: "Day 1 tracker",
          owner: "athlete",
          reason: "A later week action.",
          linkedSchoolOrJourneyDomain: null,
          dueDate: null,
          evidenceRequired: "Tracker",
          completed: false,
          barrier: null,
          href: "/dashboard/recruiting-board/plan",
        },
      ],
      whoOwnsIt: "athlete",
      whenDue: null,
      pipeline: null,
      readiness: { checklist: [], passportLabel: "Passport", metCount: 0, totalCount: 0 },
      journeyChanges: [],
      supportRequests: [],
      deadlines: [],
      recentWins: [],
      loadError: null,
    };
    const nextStep: NextStepModel = {
      step: {
        id: "recruiting:incomplete_profile",
        tier: "recruiting_blocking",
        title: "Finish your athlete recruiting profile",
        reason: "Position and class year are required before a board can be built.",
        href: "/dashboard/recruiting-board",
        ctaLabel: "Finish profile",
        estimatedEffort: "5 minutes",
        blocking: true,
        dueAt: null,
        autopilotActionId: null,
      },
      awaiting: [],
      provenance: { kind: "deterministic_rules" },
      loadError: null,
    };

    const first = renderToStaticMarkup(
      createElement(AthleteOverviewHome, {
        model,
        nextStep,
        canWrite: true,
        singleFirstAction: true,
      }),
    );
    expect(first).toContain("Start here");
    expect(first).toContain("Missing inputs");
    expect(first).toContain("Nothing is sent to a coach.");
    expect(first).not.toContain("Review required");
    expect(first).toContain("Finish profile");
    expect(first).toContain('data-primary-action="true"');
    expect(first).not.toContain("Also queued");
    expect(first).not.toContain("Day 1 tracker");
    expect(first.match(/data-primary-action="true"/g)).toHaveLength(1);

    const returning = renderToStaticMarkup(
      createElement(AthleteOverviewHome, {
        model: { ...model, recruitingStage: "Building readiness" },
        nextStep,
        canWrite: true,
        singleFirstAction: false,
      }),
    );
    expect(returning).toContain("Do this next");
    expect(returning).toContain("Review required");
    expect(returning).toContain("Also queued");
    expect(returning).toContain("Day 1 tracker");
    expect(returning).not.toContain("This is the only step");
  });

  it("does not hide the queue when another tier is the emphasized step", () => {
    expect(
      homeShowsSingleFirstAction({
        ...firstVisit,
        emphasizedStepId: "sprint:accepted",
      }),
    ).toBe(false);
    expect(homeShowsSingleFirstAction({ ...firstVisit, emphasizedStepId: null })).toBe(false);
  });
});
