/**
 * External Task Handoff Contract.
 *
 * Connectivity fixtures are produced by the real `buildSourceConnectivity`
 * rather than hand-written `SourceConnectivity` objects. That is deliberate: the
 * claim under test is "a handoff card cannot say Connected unless the spine
 * already said Connected for this athlete", and hand-writing the input would
 * test a copy of the spine instead of the spine.
 */
import { describe, expect, it, beforeEach } from "vitest";
import { buildSourceConnectivity } from "@/lib/intelligence-spine/connectivity";
import { INTEGRATION_REGISTRY } from "@/lib/integrations/registry";
import {
  buildEcosystemHandoffs,
  primaryEligibleHandoff,
  type ConcreteActivity,
  type EcosystemHandoffContext,
} from "./build-handoffs";
import {
  HANDOFF_LAUNCH_URL_ENV_VARS,
  parseHandoffLaunchUrl,
  resolveHandoffLaunchUrls,
} from "./launch-url";
import {
  clearEcosystemHandoffEvents,
  listEcosystemHandoffEvents,
  trackEcosystemHandoffEvent,
} from "./analytics";
import {
  HANDOFF_PROVIDERS,
  missingHandoffAnswers,
  selfReportCompletesHouzeWork,
  type EcosystemHandoff,
  type HandoffProvider,
} from "./types";

type SyncRow = {
  sourceApp: string;
  reportCount: number;
  lastSuccessAt: string | null;
  stale: boolean;
};

function sync(rows: Partial<Record<string, number>>): SyncRow[] {
  return Object.entries(rows).map(([sourceApp, reportCount]) => ({
    sourceApp,
    reportCount: reportCount ?? 0,
    lastSuccessAt: (reportCount ?? 0) > 0 ? "2026-09-20T00:00:00.000Z" : null,
    stale: false,
  }));
}

/** A deployment with ingest credentials and nothing delivered for this athlete. */
function coldConnectivity() {
  return buildSourceConnectivity({
    sync: sync({ vanta: 0, gamespeed: 0, nil_roster: 0 }),
    credentialsConfigured: true,
    nilRosterConfigured: true,
    connections: [],
  });
}

const ACTIVITY: ConcreteActivity = {
  taskLabel: "Complete your scheduled movement screen",
  reason: "Your program booked a screen for Friday and it has not been recorded.",
  completionDefinition: "The screen shows as finished on your own results screen.",
  estimatedTime: "20 minutes",
};

function build(overrides: Partial<EcosystemHandoffContext> = {}) {
  return buildEcosystemHandoffs({
    connectivity: coldConnectivity(),
    ...overrides,
  });
}

function byProvider(
  handoffs: readonly EcosystemHandoff[],
  provider: HandoffProvider,
): EcosystemHandoff | undefined {
  return handoffs.find((item) => item.provider === provider);
}

describe("every outbound card answers all five questions", () => {
  it("leaves no answer blank across every provider that can produce a card", () => {
    const plan = build({
      launchUrls: {
        vanta: "https://vanta.example.com/screen/abc123",
        gamespeed: "https://gamespeed.example.com/baseline",
        nil_roster: "https://nilroster.example.com/profile",
        nil_base: "https://nilbase.example.com/athlete/tasks/w-9",
        secrets_to_athleticism: "https://secrets.example.com/today/leverage-1",
      },
      vantaActivity: ACTIVITY,
      secretsLesson: ACTIVITY,
      nilBaseTask: ACTIVITY,
      nilRoster: { status: "connected", productionReportCount: 2 },
      connectivity: buildSourceConnectivity({
        sync: sync({ vanta: 0, gamespeed: 0, nil_roster: 2 }),
        credentialsConfigured: true,
        nilRosterConfigured: true,
        connections: [
          {
            sourceApp: "nil_roster",
            status: "connected",
            enrollmentKind: "production",
            consentedAt: "2026-09-01T00:00:00.000Z",
            productionReportCount: 2,
          },
        ],
      }),
    });

    expect(plan.handoffs.length).toBeGreaterThan(0);
    for (const handoff of plan.handoffs) {
      expect(
        missingHandoffAnswers(handoff),
        `${handoff.id} answers why/what/done-when/sync/return`,
      ).toEqual([]);
    }
  });

  it("supplies a manual fallback instead of a dead control when no link exists", () => {
    const plan = build({ vantaActivity: ACTIVITY });
    for (const handoff of plan.handoffs) {
      expect(handoff.launchUrl).toBeNull();
      expect(handoff.manualFallback?.trim()).toBeTruthy();
      expect(handoff.returnBehavior).toBe("manual_return_no_link_available");
      expect(missingHandoffAnswers(handoff)).toEqual([]);
    }
  });

  it("always explains how to get back", () => {
    const withLink = build({
      launchUrls: { gamespeed: "https://gamespeed.example.com/baseline" },
    });
    const gamespeed = byProvider(withLink.handoffs, "gamespeed")!;
    expect(gamespeed.returnBehavior).toBe("new_tab_houze_stays_open");
    expect(gamespeed.returnInstruction).toMatch(/new tab/i);
    expect(gamespeed.returnInstruction).toMatch(/Athlete Houze stays open/i);
  });
});

describe("connection status is athlete-specific and never inferred from a website", () => {
  it("reports Not connected for a source with no linked report for this athlete", () => {
    const plan = build({ vantaActivity: ACTIVITY });
    expect(byProvider(plan.handoffs, "gamespeed")!.connectionStatus).toBe(
      "not_connected",
    );
    expect(byProvider(plan.handoffs, "vanta")).toBeUndefined();
    expect(plan.handoffs.every((item) => item.connectionStatus !== "connected")).toBe(
      true,
    );
  });

  it("cannot promote a provider the spine does not report as Connected", () => {
    // Credentials absent: GameSpeed is Human guided, never Connected, even if a
    // count was supplied for Vanta. The baseline is still the task.
    const plan = buildEcosystemHandoffs({
      connectivity: buildSourceConnectivity({
        sync: sync({ vanta: 9 }),
        credentialsConfigured: false,
        nilRosterConfigured: false,
      }),
      vantaActivity: ACTIVITY,
    });
    expect(byProvider(plan.handoffs, "gamespeed")!.connectionStatus).toBe(
      "human_guided",
    );
    expect(plan.handoffs.every((item) => item.connectionStatus !== "connected")).toBe(
      true,
    );
  });

  it("treats a product with no integration in this repository as Planned", () => {
    const plan = build({
      secretsLesson: ACTIVITY,
      nilBaseTask: ACTIVITY,
      launchUrls: { nil_base: "https://nilbase.example.com/athlete/tasks/w-9" },
    });
    expect(byProvider(plan.handoffs, "secrets_to_athleticism")!.connectionStatus).toBe(
      "planned",
    );
    expect(byProvider(plan.handoffs, "nil_base")!.connectionStatus).toBe("planned");
  });
});

describe("GameSpeed", () => {
  it("offers the baseline as the typical first task", () => {
    const gamespeed = byProvider(build().handoffs, "gamespeed")!;
    expect(gamespeed.taskLabel).toBe("Run your GameSpeed baseline");
    expect(gamespeed.taskType).toBe("baseline_measurement");
  });

  it("does not say scores sync without a linked report proving it", () => {
    const gamespeed = byProvider(build().handoffs, "gamespeed")!;
    expect(gamespeed.syncExplanation).toMatch(/nothing comes back automatically/i);
    expect(gamespeed.syncExplanation).not.toMatch(/already reaches/i);
    expect(gamespeed.completionEvidence).toBe("athlete_self_report_only");
  });

  it("moves to one movement assessment once a fresh linked round exists", () => {
    const plan = buildEcosystemHandoffs({
      connectivity: buildSourceConnectivity({
        sync: sync({ gamespeed: 3 }),
        credentialsConfigured: true,
        nilRosterConfigured: true,
      }),
    });
    expect(byProvider(plan.handoffs, "gamespeed")).toBeUndefined();
    expect(
      plan.suppressed.find((item) => item.provider === "gamespeed")?.reason,
    ).toBe("already_done");
    expect(byProvider(plan.handoffs, "vanta")!.taskType).toBe("assessment_activity");
    expect(byProvider(plan.handoffs, "vanta")!.connectionStatus).not.toBe("connected");
  });

  it("reports Disabled ingest as Human guided, never as Connected", () => {
    const plan = buildEcosystemHandoffs({
      connectivity: buildSourceConnectivity({
        sync: sync({ gamespeed: 0 }),
        credentialsConfigured: false,
        nilRosterConfigured: false,
      }),
    });
    const gamespeed = byProvider(plan.handoffs, "gamespeed")!;
    expect(gamespeed.connectionStatus).toBe("human_guided");
    expect(gamespeed.connectionStatus).not.toBe("connected");
    expect(gamespeed.manualFallback).toMatch(/your own device/i);
    expect(gamespeed.syncExplanation).toMatch(/nothing comes back automatically/i);
  });
});

describe("Vanta", () => {
  it("does not offer Vanta before a GameSpeed baseline exists", () => {
    const plan = build({ vantaActivity: ACTIVITY });
    expect(byProvider(plan.handoffs, "vanta")).toBeUndefined();
    expect(
      plan.suppressed.find((item) => item.provider === "vanta")?.reason,
    ).toBe("not_the_development_task");
  });

  it("uses a supplied activity only after a fresh baseline and no Vanta proof", () => {
    const vanta = byProvider(
      build({
        vantaActivity: ACTIVITY,
        connectivity: buildSourceConnectivity({
          sync: sync({ gamespeed: 1, vanta: 0 }),
          credentialsConfigured: true,
          nilRosterConfigured: true,
        }),
      }).handoffs,
      "vanta",
    )!;
    expect(vanta.taskLabel).toBe(ACTIVITY.taskLabel);
    expect(vanta.reason).toContain(ACTIVITY.reason);
    expect(vanta.reason).toMatch(/not independently verified game performance/i);
    expect(vanta.taskType).toBe("assessment_activity");
    expect(vanta.connectionStatus).toBe("not_connected");
  });

  it("does not launch from a bare Vanta front door", () => {
    for (const candidate of [
      "https://vanta.example.com",
      "https://vanta.example.com/",
      "https://vanta.example.com/dashboard",
      "https://vanta.example.com/login",
    ]) {
      expect(parseHandoffLaunchUrl(candidate, "vanta")).toMatchObject({
        ok: false,
        reason: "path_not_specific",
      });
    }
  });
});

describe("NIL Roster respects pairing status", () => {
  it("sends the athlete to redeem an outstanding pairing code", () => {
    const plan = build({ nilRoster: { status: "pending" } });
    const nil = byProvider(plan.handoffs, "nil_roster")!;
    expect(nil.taskType).toBe("account_pairing");
    expect(nil.connectionStatus).toBe("not_connected");
    // Redeeming enables a connection; it does not by itself deliver anything.
    expect(nil.syncExplanation).toMatch(/not yet/i);
  });

  it("offers no NIL Roster task at all when no account is linked", () => {
    const plan = build({ nilRoster: null });
    expect(byProvider(plan.handoffs, "nil_roster")).toBeUndefined();
    expect(
      plan.suppressed.find((item) => item.provider === "nil_roster")?.reason,
    ).toBe("no_pairing");
  });

  it("does not treat a canary-only delivery as a linked account", () => {
    const plan = buildEcosystemHandoffs({
      connectivity: buildSourceConnectivity({
        sync: sync({ nil_roster: 1 }),
        credentialsConfigured: true,
        nilRosterConfigured: true,
        connections: [
          {
            sourceApp: "nil_roster",
            status: "linked",
            enrollmentKind: "canary",
            canaryReportCount: 1,
          },
        ],
      }),
      nilRoster: { status: "linked", productionReportCount: 0 },
    });
    expect(byProvider(plan.handoffs, "nil_roster")).toBeUndefined();
    expect(
      plan.suppressed.find((item) => item.provider === "nil_roster")?.reason,
    ).toBe("no_pairing");
  });

  it("offers profile and opportunity updates once production updates are arriving", () => {
    const connectivity = buildSourceConnectivity({
      sync: sync({ nil_roster: 4 }),
      credentialsConfigured: true,
      nilRosterConfigured: true,
      connections: [
        {
          sourceApp: "nil_roster",
          status: "connected",
          enrollmentKind: "production",
          consentedAt: "2026-09-01T00:00:00.000Z",
          productionReportCount: 4,
        },
      ],
    });

    const profile = byProvider(
      buildEcosystemHandoffs({
        connectivity,
        nilRoster: { status: "connected", productionReportCount: 4 },
      }).handoffs,
      "nil_roster",
    )!;
    expect(profile.taskType).toBe("profile_update");
    expect(profile.connectionStatus).toBe("connected");
    expect(profile.syncExplanation).toMatch(/already approved for sharing/i);
    // Opportunity activity is never presented as merit or earnings.
    expect(profile.syncExplanation).toMatch(/not athletic merit or guaranteed earnings/i);

    const opportunity = byProvider(
      buildEcosystemHandoffs({
        connectivity,
        nilRoster: { status: "connected", productionReportCount: 4 },
        nilRosterOpportunity: ACTIVITY,
      }).handoffs,
      "nil_roster",
    )!;
    expect(opportunity.taskType).toBe("opportunity_update");
    expect(opportunity.taskLabel).toBe(ACTIVITY.taskLabel);
  });
});

describe("Secrets to Athleticism is treated as an external tool", () => {
  it("can link to a specific lesson flow", () => {
    const secrets = byProvider(
      build({
        secretsLesson: ACTIVITY,
        launchUrls: {
          secrets_to_athleticism: "https://secrets.example.com/today/leverage-1",
        },
      }).handoffs,
      "secrets_to_athleticism",
    )!;
    expect(secrets.taskType).toBe("lesson_flow");
    expect(secrets.launchUrl).toBe("https://secrets.example.com/today/leverage-1");
  });

  it("never claims anything comes back, because no integration exists", () => {
    const secrets = byProvider(
      build({ secretsLesson: ACTIVITY }).handoffs,
      "secrets_to_athleticism",
    )!;
    expect(secrets.connectionStatus).toBe("planned");
    expect(secrets.syncExplanation).toMatch(/^No\./);
    expect(secrets.completionEvidence).toBe("athlete_self_report_only");
  });

  it("is absent from the canonical integration registry", () => {
    // It has no ingest contract, identity mapping, or sender. Adding it to the
    // registry to make a type fit would be the dishonest fix.
    // Compared as strings: the registry's union not containing it is the point,
    // so a narrowed comparison would assert the type rather than the data.
    const registered = INTEGRATION_REGISTRY.map((def) => def.provider as string);
    expect(registered).not.toContain("secrets_to_athleticism");
  });
});

describe("NIL Base is never an athlete app to explore", () => {
  it("produces no card without a specific athlete-portal task", () => {
    const plan = build({
      launchUrls: { nil_base: "https://nilbase.example.com/athlete/tasks/w-9" },
    });
    expect(byProvider(plan.handoffs, "nil_base")).toBeUndefined();
    expect(
      plan.suppressed.find((item) => item.provider === "nil_base")?.reason,
    ).toBe("no_concrete_activity");
  });

  it("produces no card without a specific task URL", () => {
    const plan = build({ nilBaseTask: ACTIVITY });
    expect(byProvider(plan.handoffs, "nil_base")).toBeUndefined();
    expect(
      plan.suppressed.find((item) => item.provider === "nil_base")?.reason,
    ).toBe("no_specific_task_url");
  });

  it("rejects the generic NIL Base home as a task URL", () => {
    for (const candidate of [
      "https://nilbase.example.com",
      "https://nilbase.example.com/",
      "https://nilbase.example.com/home",
      "https://nilbase.example.com/app",
      "https://nilbase.example.com/sign-in",
    ]) {
      expect(
        parseHandoffLaunchUrl(candidate, "nil_base"),
        candidate,
      ).toMatchObject({ ok: false, reason: "path_not_specific" });
    }
  });

  it("accepts only a specific athlete portal task path", () => {
    expect(
      parseHandoffLaunchUrl(
        "https://nilbase.example.com/athlete/tasks/w-9",
        "nil_base",
      ),
    ).toMatchObject({ ok: true });
  });

  it("is never eligible to become the emphasized next step", () => {
    const plan = build({
      nilBaseTask: ACTIVITY,
      launchUrls: { nil_base: "https://nilbase.example.com/athlete/tasks/w-9" },
      connectivity: buildSourceConnectivity({
        // A fresh GameSpeed count makes the Vanta assessment the development task.
        // NIL Base may exist beside it and must not become that task.
        sync: sync({ gamespeed: 2 }),
        credentialsConfigured: true,
        nilRosterConfigured: true,
      }),
    });
    expect(byProvider(plan.handoffs, "nil_base")).toBeDefined();
    expect(primaryEligibleHandoff(plan)!.provider).not.toBe("nil_base");
    expect(primaryEligibleHandoff(plan)!.taskType).toBe("assessment_activity");
  });
});

/** A deployment with no Athlete Houze site URL configured. */
const NO_ENV = {} as NodeJS.ProcessEnv;

describe("launch URL parsing", () => {
  it("rejects unsafe transport before a card can render it", () => {
    const cases: Array<[string, string]> = [
      ["http://gamespeed.example.com/baseline", "scheme_not_https"],
      // A parseable URL with a dangerous scheme, so the scheme check catches it.
      ["javascript:alert(1)", "scheme_not_https"],
      ["data:text/html,<script>alert(1)</script>", "scheme_not_https"],
      ["https://user:pw@gamespeed.example.com/baseline", "credentials_in_url"],
      ["https://gamespeed.example.com:8443/baseline", "explicit_port"],
      ["https://127.0.0.1/baseline", "host_is_address"],
      ["https://localhost/baseline", "host_is_address"],
      ["not a url at all", "not_a_url"],
      ["", "not_configured"],
    ];
    for (const [candidate, reason] of cases) {
      expect(
        parseHandoffLaunchUrl(candidate, "gamespeed", NO_ENV),
        candidate,
      ).toMatchObject({ ok: false, reason });
    }
  });

  it("rejects a handoff that points back at Athlete Houze", () => {
    expect(
      parseHandoffLaunchUrl(
        "https://athletehouze.com/dashboard",
        "gamespeed",
        NO_ENV,
      ),
    ).toMatchObject({ ok: false, reason: "host_is_athlete_houze" });
  });

  it("configures nothing by default, so every provider degrades to a fallback", () => {
    const resolved = resolveHandoffLaunchUrls(NO_ENV);
    expect(Object.keys(resolved.urls)).toEqual([]);
    for (const provider of HANDOFF_PROVIDERS) {
      expect(resolved.rejections[provider]).toBe("not_configured");
    }
  });

  it("reads each provider from its own documented variable", () => {
    const resolved = resolveHandoffLaunchUrls({
      [HANDOFF_LAUNCH_URL_ENV_VARS.gamespeed]:
        "https://gamespeed.example.com/baseline",
    } as NodeJS.ProcessEnv);
    expect(resolved.urls.gamespeed).toBe("https://gamespeed.example.com/baseline");
    expect(resolved.urls.vanta).toBeUndefined();
  });
});

describe("self-reported completion is never evidence", () => {
  it("never lets a self report complete Athlete Houze work", () => {
    const plan = build({ vantaActivity: ACTIVITY });
    for (const handoff of plan.handoffs) {
      expect(selfReportCompletesHouzeWork(handoff)).toBe(false);
    }
  });
});

describe("analytics uses the first-party buffer and no vendor", () => {
  beforeEach(() => {
    clearEcosystemHandoffEvents();
  });

  it("records the four contract events with the status the athlete was shown", () => {
    const gamespeed = byProvider(build().handoffs, "gamespeed")!;
    trackEcosystemHandoffEvent("ecosystem_handoff_viewed", gamespeed);
    trackEcosystemHandoffEvent("ecosystem_handoff_opened", gamespeed);
    trackEcosystemHandoffEvent("ecosystem_handoff_returned", gamespeed);
    trackEcosystemHandoffEvent("ecosystem_task_marked_complete", gamespeed);

    const events = listEcosystemHandoffEvents();
    expect(events.map((event) => event.event)).toEqual([
      "ecosystem_handoff_viewed",
      "ecosystem_handoff_opened",
      "ecosystem_handoff_returned",
      "ecosystem_task_marked_complete",
    ]);
    for (const event of events) {
      expect(event.provider).toBe("gamespeed");
      expect(event.connectionStatus).toBe("not_connected");
      expect(event.launchable).toBe(false);
      expect(event.completionEvidence).toBe("athlete_self_report_only");
    }
  });

  it("carries no free-text payload, so athlete data cannot leak into an event", () => {
    const gamespeed = byProvider(build().handoffs, "gamespeed")!;
    const event = trackEcosystemHandoffEvent("ecosystem_handoff_viewed", gamespeed)!;
    expect(Object.keys(event).sort()).toEqual([
      "at",
      "completionEvidence",
      "connectionStatus",
      "event",
      "launchable",
      "provider",
      "taskType",
    ]);
    const serialized = JSON.stringify(event);
    expect(serialized).not.toContain(gamespeed.reason);
    expect(serialized).not.toContain(gamespeed.taskLabel);
  });

  it("drops an event name outside the contract", () => {
    const gamespeed = byProvider(build().handoffs, "gamespeed")!;
    expect(
      trackEcosystemHandoffEvent(
        // @ts-expect-error deliberately outside the union
        "ecosystem_handoff_exfiltrated",
        gamespeed,
      ),
    ).toBeNull();
    expect(listEcosystemHandoffEvents()).toEqual([]);
  });

  it("adds no analytics vendor", () => {
    const source = String(trackEcosystemHandoffEvent);
    expect(source).not.toMatch(/posthog|mixpanel|segment|gtag|dataLayer|fetch\(/i);
  });
});

describe("the contract reuses the canonical integration registry", () => {
  it("draws every registered provider id from the registry, not a second list", () => {
    const registryProviders = new Set(
      INTEGRATION_REGISTRY.map((def) => def.provider as string),
    );
    for (const provider of HANDOFF_PROVIDERS) {
      if (provider === "secrets_to_athleticism") continue;
      expect(registryProviders.has(provider), provider).toBe(true);
    }
  });

  it("never offers a first-party Houze surface as an outbound handoff", () => {
    for (const provider of ["athlete_houze", "recruiting_board", "recruiting_fitmap"]) {
      expect(HANDOFF_PROVIDERS).not.toContain(provider);
    }
  });
});
