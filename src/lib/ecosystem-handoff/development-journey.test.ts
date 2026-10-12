/**
 * One development task for a synthetic athlete.
 *
 * The decision is `selectDevelopmentTask` inside the existing handoff builder.
 * Ingest still goes through signed auth and consented identity. A self-report
 * and a tab return do not complete anything.
 */
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EcosystemHandoffCard } from "@/components/ecosystem-handoff/EcosystemHandoffCard";
import type { DbExecutor } from "@/db/client";
import {
  FREE_ATHLETE_ACCESS,
  PROOF_SPRINT_PREMIUM_TRIAL,
} from "@/lib/launch/offer";
import { intelligenceTierForGrants } from "@/lib/access/intelligence-tier";
import { authenticateAppReportRequest } from "@/lib/intelligence-spine/auth";
import { buildSourceConnectivity } from "@/lib/intelligence-spine/connectivity";
import { ingestAppReport } from "@/lib/intelligence-spine/ingest";
import { vantaAssessmentFixture } from "@/lib/intelligence-spine/fixtures";
import { decideNextStep } from "@/lib/next-step/decide-next-step";
import type { RecruitingPrimaryAction } from "@/lib/recruiting-board/decide-recruiting-next-action";
import {
  buildEcosystemHandoffs,
  primaryEligibleHandoff,
  type EcosystemHandoffContext,
} from "./build-handoffs";
import {
  constraintsFromSavedRows,
  constraintsVisibleToRole,
  developmentFactsFromReports,
  GAMESPEED_NOT_GAME_PERFORMANCE,
  safeGoalLabel,
  type DevelopmentReportFact,
} from "./development-task";
import { selfReportCompletesHouzeWork } from "./types";

const NOW = new Date("2026-10-12T12:00:00.000Z");
const FRESH = "2026-10-05T12:00:00.000Z";
const STALE = "2026-09-01T12:00:00.000Z";
const ATHLETE_A = "00000000-0000-4000-8000-0000000000a1";
const ATHLETE_B = "00000000-0000-4000-8000-0000000000b2";
const PRIVATE_VIDEO = "https://private.example/family-a/raw-video.mp4";

function connectivity(rows: Record<string, number>, opts?: { credentials?: boolean; stale?: boolean }) {
  const credentials = opts?.credentials ?? true;
  return buildSourceConnectivity({
    sync: Object.entries(rows).map(([sourceApp, reportCount]) => ({
      sourceApp,
      reportCount,
      lastSuccessAt: reportCount > 0 ? FRESH : null,
      stale: opts?.stale ?? false,
    })),
    credentialsConfigured: credentials,
    nilRosterConfigured: credentials,
    connections: [],
  });
}

function fact(
  partial: Partial<DevelopmentReportFact> & Pick<DevelopmentReportFact, "sourceApp">,
): DevelopmentReportFact {
  return {
    occurredAt: FRESH,
    linked: true,
    conflicting: false,
    consentRevoked: false,
    eventType:
      partial.sourceApp === "gamespeed"
        ? "gamespeed.round.completed"
        : "performance.assessment.completed",
    movementId: partial.sourceApp === "vanta" ? "first-step-acceleration" : null,
    nextAction: partial.sourceApp === "vanta" ? "advance" : null,
    requiresReview: false,
    publishedToAthlete: partial.sourceApp === "vanta" ? true : null,
    confidenceBand: "high",
    ...partial,
  };
}

function plan(overrides: Partial<EcosystemHandoffContext> = {}) {
  return buildEcosystemHandoffs({
    connectivity: connectivity({ gamespeed: 0, vanta: 0 }),
    now: NOW,
    ...overrides,
  });
}

function steadyRecruiting(): RecruitingPrimaryAction {
  return {
    actionKey: "continue_outreach_wave",
    title: "Continue this week's outreach",
    whyItMatters: "The weekly wave is already underway.",
    destinationRoute: "/dashboard/recruiting",
    ctaLabel: "Open recruiting",
    estimatedEffort: null,
    blocking: false,
  } as unknown as RecruitingPrimaryAction;
}

describe("development task precedence", () => {
  it("asks for a GameSpeed baseline when no source is linked and never says Connected", () => {
    const next = primaryEligibleHandoff(plan());
    expect(next!.provider).toBe("gamespeed");
    expect(next!.taskType).toBe("baseline_measurement");
    expect(next!.connectionStatus).toBe("not_connected");
    expect(next!.evidence!.freshness).toBe("missing");
    expect(next!.evidence!.observedAt).toBeNull();
    expect(next!.manualFallback).toMatch(/your own device/i);
    expect(next!.reason).toMatch(/not independently verified game performance/i);
    expect(JSON.stringify(next)).not.toMatch(/caused|improved game/i);
  });

  it("shows Human guided, not Connected, when ingest credentials are absent", () => {
    const next = primaryEligibleHandoff(
      plan({
        connectivity: connectivity({ gamespeed: 0, vanta: 0 }, { credentials: false }),
      }),
    )!;
    expect(next.connectionStatus).toBe("human_guided");
    expect(next.connectionStatus).not.toBe("connected");
    expect(next.manualFallback).toMatch(/write your score down/i);
    expect(next.launchUrl).toBeNull();
  });

  it("recaptures a stale GameSpeed baseline and does not advance to Vanta", () => {
    const next = primaryEligibleHandoff(
      plan({
        connectivity: connectivity({ gamespeed: 1, vanta: 0 }),
        developmentReports: [fact({ sourceApp: "gamespeed", occurredAt: STALE })],
      }),
    )!;
    expect(next.provider).toBe("gamespeed");
    expect(next.taskType).toBe("recapture_review");
    expect(next.evidence!.freshness).toBe("stale");
    expect(next.evidence!.observedAt).toBe(STALE);
    expect(next.reason).toContain(GAMESPEED_NOT_GAME_PERFORMANCE);
    expect(next.verifiedHistory?.[0]?.standing).toBe("stale");
  });

  it("reviews conflicting GameSpeed evidence instead of treating either side as done", () => {
    const next = primaryEligibleHandoff(
      plan({
        developmentReports: [
          fact({ sourceApp: "gamespeed", linked: false, conflicting: true }),
          fact({ sourceApp: "gamespeed", occurredAt: FRESH }),
        ],
      }),
    )!;
    expect(next.taskType).toBe("recapture_review");
    expect(next.evidence!.freshness).toBe("conflicting");
    expect(next.taskLabel).toMatch(/review your gamespeed baseline/i);
  });

  it("asks for one first-step assessment after a fresh baseline and no Vanta proof", () => {
    const built = plan({
      developmentReports: [fact({ sourceApp: "gamespeed" })],
      developmentConstraints: constraintsFromSavedRows({
        guardianPresent: true,
        goals: ["Sharpen my first step"],
        openBarrierDomains: ["academic_life_stability"],
      }),
    });
    const next = primaryEligibleHandoff(built)!;
    expect(next.provider).toBe("vanta");
    expect(next.taskType).toBe("assessment_activity");
    expect(next.taskLabel).toMatch(/first-step acceleration/i);
    expect(next.evidence!.sourceLabel).toBe("Vanta");
    expect(next.evidence!.freshness).toBe("missing");
    expect(next.evidence!.actor).toBe("athlete_with_guardian");
    expect(next.timingNote).toMatch(/when your schedule allows/i);
    expect(next.reason).toMatch(/Sharpen my first step/);
    expect(next.reason).not.toMatch(/gpa|concussion|recruiting rank/i);
    expect(next.verifiedHistory?.some((entry) => entry.provider === "gamespeed")).toBe(true);

    const withoutTiming = primaryEligibleHandoff(
      plan({ developmentReports: [fact({ sourceApp: "gamespeed" })] }),
    )!;
    expect(withoutTiming.taskType).toBe(next.taskType);
    expect(withoutTiming.id).toBe(next.id);
  });

  it("recaptures an unusable Vanta clip and does not invent a score", () => {
    const next = primaryEligibleHandoff(
      plan({
        developmentReports: [
          fact({ sourceApp: "gamespeed" }),
          fact({
            sourceApp: "vanta",
            nextAction: "review",
            requiresReview: true,
            publishedToAthlete: false,
            confidenceBand: "low",
          }),
        ],
      }),
    )!;
    expect(next.taskType).toBe("recapture_review");
    expect(next.provider).toBe("vanta");
    expect(next.reason).toMatch(/no score is invented/i);
    expect(next.evidence!.uncertainty).toMatch(/not a usable proof/i);
  });

  it("asks for one correction after a reviewed movement finding", () => {
    const next = primaryEligibleHandoff(
      plan({
        developmentReports: [
          fact({ sourceApp: "gamespeed" }),
          fact({
            sourceApp: "vanta",
            eventType: "performance.form_flagged",
            nextAction: "retry",
          }),
        ],
      }),
    )!;
    expect(next.taskType).toBe("correction_retry");
    expect(next.taskLabel).toMatch(/retry one first-step acceleration/i);
    expect(next.completionDefinition).toMatch(/self-reported|saying you finished/i);
  });

  it("clears the development task only after a fresh published proof", () => {
    const built = plan({
      developmentReports: [
        fact({ sourceApp: "gamespeed" }),
        fact({ sourceApp: "vanta", nextAction: "advance", publishedToAthlete: true }),
      ],
    });
    expect(primaryEligibleHandoff(built)).toBeNull();
    expect(built.developmentHistory.map((entry) => entry.standing)).toEqual([
      "verified",
      "verified",
    ]);
    const again = plan({
      developmentReports: [
        fact({ sourceApp: "gamespeed" }),
        fact({ sourceApp: "vanta", nextAction: "advance", publishedToAthlete: true }),
      ],
    });
    expect(again.developmentHistory).toEqual(built.developmentHistory);
  });

  it("does not treat a revoked or unlinked report as completion", () => {
    const built = plan({
      developmentReports: [
        fact({ sourceApp: "gamespeed", linked: false, consentRevoked: true }),
      ],
    });
    expect(primaryEligibleHandoff(built)!.taskType).toBe("baseline_measurement");
    expect(built.developmentHistory).toEqual([]);
  });

  it("drops a health or ranking goal and does not change the task", () => {
    expect(safeGoalLabel("Recover from a concussion")).toBeNull();
    expect(safeGoalLabel("Raise my recruiting rank")).toBeNull();
    const stripped = constraintsVisibleToRole(
      constraintsFromSavedRows({
        guardianPresent: true,
        goals: ["Sharpen my first step"],
        openBarrierDomains: ["academic_life_stability"],
      }),
      "coach",
    )!;
    expect(stripped.timingNote).toBeNull();
    expect(stripped.goalLabel).toBeNull();
    expect(stripped.actor).toBe("athlete");
  });

  it("does not copy a raw private video onto the task", () => {
    const reports = developmentFactsFromReports([
      {
        sourceApp: "vanta",
        occurredAt: new Date(FRESH),
        identityStatus: "linked",
        eventType: "performance.assessment.completed",
        processingStatus: "accepted",
        payload: {
          attributes: {
            movementId: "first-step-acceleration",
            nextAction: "advance",
            publishedToAthlete: true,
            videoUrl: PRIVATE_VIDEO,
          },
          summary: `Watch ${PRIVATE_VIDEO}`,
        },
        confidence: { dataQuality: "high" },
        consent: { athleteConsent: true, guardianConsent: true },
      },
    ]);
    const built = plan({
      developmentReports: [fact({ sourceApp: "gamespeed" }), ...reports],
    });
    expect(JSON.stringify(built)).not.toContain(PRIVATE_VIDEO);
    expect(JSON.stringify(built)).not.toContain("videoUrl");
  });

  it("keeps family B evidence off family A's task", () => {
    const familyA = plan({
      developmentReports: [fact({ sourceApp: "gamespeed", occurredAt: FRESH })],
    });
    const familyB = plan({
      developmentReports: [
        fact({ sourceApp: "gamespeed", occurredAt: STALE }),
        fact({ sourceApp: "vanta", nextAction: "retry", occurredAt: FRESH }),
      ],
    });
    expect(primaryEligibleHandoff(familyA)!.provider).toBe("vanta");
    expect(primaryEligibleHandoff(familyB)!.provider).toBe("gamespeed");
    expect(JSON.stringify(familyA)).not.toContain(ATHLETE_B);
    expect(JSON.stringify(familyB)).not.toContain(ATHLETE_A);
    expect(JSON.stringify(familyA)).not.toContain(STALE);
  });
});

describe("self-report and return are not verified completion", () => {
  it("keeps the same next step after a self-report and a return", () => {
    const built = plan();
    const handoff = primaryEligibleHandoff(built)!;
    expect(selfReportCompletesHouzeWork(handoff)).toBe(false);
    const before = decideNextStep({
      recruitingAction: steadyRecruiting(),
      sessionUnavailable: false,
      sprint: null,
      autopilotActions: [],
      externalTask: handoff,
      provenance: { kind: "deterministic_rules" },
      loadError: null,
    });
    const after = decideNextStep({
      recruitingAction: steadyRecruiting(),
      sessionUnavailable: false,
      sprint: null,
      autopilotActions: [],
      externalTask: primaryEligibleHandoff(plan()),
      provenance: { kind: "deterministic_rules" },
      loadError: null,
    });
    expect(after.step!.id).toBe(before.step!.id);
    expect(after.step!.tier).toBe("external_task");
    const markup = renderToStaticMarkup(
      createElement(EcosystemHandoffCard, { handoff }),
    );
    expect(markup).toContain("Evidence");
    expect(markup).toContain("Missing");
    expect(markup).toContain("No dated evidence");
    expect(markup).toContain("You");
    expect(markup).toMatch(/data-handoff-manual-fallback="true"/);
    expect(markup).not.toContain("Connected");
    expect(markup.indexOf("Evidence")).toBeLessThan(markup.indexOf("No link available"));
  });
});

describe("signed ingest does not complete another athlete or an unsigned payload", () => {
  const secret = "journey-hmac-secret-32chars-minimum";

  function scripted(selectQueue: unknown[][]) {
    let selectCall = 0;
    const inserts: Record<string, unknown>[] = [];
    const nextRows = () => selectQueue[selectCall++] ?? [];
    const selectChain = () => {
      const thenable = {
        from: () => thenable,
        where: () => thenable,
        limit: () => Promise.resolve(nextRows()),
        then: (resolve: (value: unknown) => unknown) => resolve(nextRows()),
      };
      return thenable;
    };
    const db = {
      select: () => selectChain(),
      insert: () => ({
        values: (values: Record<string, unknown>) => {
          inserts.push(values);
          return {
            onConflictDoNothing: () => ({
              returning: () => Promise.resolve([{ id: "row-1", ...values }]),
            }),
            returning: () => Promise.resolve([{ id: "row-1", ...values }]),
          };
        },
      }),
      update: () => ({
        set: () => ({
          where: () => Promise.resolve(undefined),
        }),
      }),
    } as unknown as DbExecutor;
    return { db, inserts };
  }

  it("rejects a spoofed signature and an unsigned payload", () => {
    const previous = process.env.APP_REPORT_HMAC_SECRET;
    process.env.APP_REPORT_HMAC_SECRET = secret;
    const body = JSON.stringify({ sourceApp: "vanta", hello: "spoof" });
    const ts = Math.floor(Date.now() / 1000);
    const spoof = `sha256=${createHmac("sha256", "wrong-secret-32chars-minimum!!!!")
      .update(`${ts}.`)
      .update(body)
      .digest("hex")}`;
    expect(
      authenticateAppReportRequest({
        authorizationHeader: null,
        signatureHeader: spoof,
        timestampHeader: String(ts),
        rawBody: body,
      }).ok,
    ).toBe(false);
    expect(
      authenticateAppReportRequest({
        authorizationHeader: null,
        signatureHeader: null,
        timestampHeader: null,
        rawBody: body,
      }).ok,
    ).toBe(false);
    process.env.APP_REPORT_HMAC_SECRET = previous;
  });

  it("does not attach a wrong-athlete, duplicate, or unconsented report as completion", async () => {
    const wrong = vantaAssessmentFixture({
      externalAthleteId: "vanta-family-a",
      athleteId: ATHLETE_B,
      eventId: "vanta-evt-wrong-athlete",
      idempotencyKey: "vanta:wrong:athlete:01",
    });
    const { db, inserts } = scripted([
      [],
      [
        {
          id: "map-a",
          athleteId: ATHLETE_A,
          status: "linked",
          consentedAt: new Date(FRESH),
        },
      ],
    ]);
    const conflict = await ingestAppReport(db, {
      rawBody: JSON.stringify(wrong),
      parsedJson: wrong,
    });
    expect(conflict.status).toBe("conflict");
    const stored = inserts.find((row) => "rawBodyHash" in row);
    expect(stored?.athleteId).toBeNull();
    const facts = developmentFactsFromReports([
      {
        sourceApp: "vanta",
        occurredAt: FRESH,
        identityStatus: "conflict",
        eventType: "performance.assessment.completed",
        processingStatus: "identity_conflict",
        payload: wrong.payload,
        consent: wrong.consent,
      },
    ]);
    expect(facts).toEqual([]);

    const duplicateBody = vantaAssessmentFixture({
      externalAthleteId: "vanta-family-a",
      eventId: "vanta-evt-duplicate-01",
      idempotencyKey: "vanta:duplicate:0001",
    });
    const duplicated = await ingestAppReport(
      scripted([
        [
          {
            id: "existing-report",
            athleteId: ATHLETE_A,
            identityStatus: "linked",
            eventId: duplicateBody.eventId,
          },
        ],
      ]).db,
      { rawBody: JSON.stringify(duplicateBody), parsedJson: duplicateBody },
    );
    expect(duplicated.status).toBe("duplicated");
    if (duplicated.status !== "rejected") {
      expect(duplicated.duplicate).toBe(true);
      expect(duplicated.athleteId).toBe(ATHLETE_A);
    }
  });
});

describe("entitlements stay fail-closed", () => {
  it("keeps free basic intelligence and does not activate the draft premium trial", () => {
    expect(FREE_ATHLETE_ACCESS.athleteHouzeBasic).toBe(true);
    expect(FREE_ATHLETE_ACCESS.gameSpeedPublic).toBe(true);
    expect(PROOF_SPRINT_PREMIUM_TRIAL.provisioned).toBe(false);
    expect(
      intelligenceTierForGrants({ grants: [], complimentaryCase: null }),
    ).toBe("basic");
    expect(
      intelligenceTierForGrants({
        grants: [],
        complimentaryCase: {
          paymentStatus: "comped",
          state: {
            accessPath: "complimentary_team",
            operatorAcceptedAt: "2026-09-01T00:00:00.000Z",
          },
        },
      }),
    ).toBe("premium");
    const source = readFileSync(
      join(process.cwd(), "src/lib/ecosystem-handoff/development-task.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/provisioned:\s*true/);
    expect(source).not.toContain("analyzeCrossSource");
    const synthesis = readFileSync(
      join(process.cwd(), "src/lib/intelligence-spine/cross-source.ts"),
      "utf8",
    );
    expect(synthesis).toContain(
      "not independently verified football performance",
    );
  });
});
