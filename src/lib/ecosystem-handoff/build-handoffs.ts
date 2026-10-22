/**
 * Build the outbound task cards for one athlete.
 *
 * Pure and synchronous, so every rule below is testable against fixtures
 * without a database or a browser.
 *
 * Two properties are load bearing:
 *
 * 1. Connection state is *projected*, never decided. It comes from the
 *    per-athlete `SourceConnectivity` that `@/lib/intelligence-spine/connectivity`
 *    already computes from linked reports and pairing state. This module cannot
 *    promote a provider to Connected, which is what stops a provider's website
 *    existing from becoming an integration claim.
 *
 * 2. A provider that cannot state WHAT / WHY / DONE-WHEN produces no card. A
 *    URL does not describe a task, so a configured link alone is never enough.
 *    Every omission is returned in `suppressed` with a reason, so "no card" is
 *    auditable rather than silent.
 */

import type { SourceConnectivity } from "@/lib/intelligence-spine/connectivity";
import {
  HANDOFF_PROVIDER_LABELS,
  type EcosystemHandoff,
  type HandoffCompletionEvidence,
  type HandoffConnectionStatus,
  type HandoffProvider,
  type HandoffReturnBehavior,
  type HandoffTaskType,
} from "./types";

/** Why a provider produced no card for this athlete. */
export type HandoffSuppressionReason =
  /** No concrete, already-relevant activity exists to send them to. */
  | "no_concrete_activity"
  /** Accounts are not linked, so nothing the athlete does there can attach. */
  | "no_pairing"
  /** No specific athlete task URL is configured for this provider. */
  | "no_specific_task_url"
  /** The athlete has already done this task. */
  | "already_done";

export interface HandoffSuppression {
  provider: HandoffProvider;
  reason: HandoffSuppressionReason;
  detail: string;
}

export interface EcosystemHandoffPlan {
  handoffs: EcosystemHandoff[];
  suppressed: HandoffSuppression[];
}

/**
 * A specific activity the caller has established is relevant right now.
 *
 * Required for Vanta, Secrets to Athleticism, and NIL Base because none of
 * those can be described generically without inventing the athlete's task.
 */
export interface ConcreteActivity {
  /** WHAT, in the athlete's words. */
  taskLabel: string;
  /** WHY this, for this athlete, now. */
  reason: string;
  /** HOW they know they are finished, observable from where they stand. */
  completionDefinition: string;
  estimatedTime?: string | null;
}

/** NIL Roster pairing facts, as `loadNilRosterConnectionView` reports them. */
export interface NilRosterPairing {
  /** `pending` means a code is outstanding and must be redeemed in NIL Roster. */
  status: string;
  productionReportCount?: number;
}

export interface EcosystemHandoffContext {
  /** Per-athlete connectivity from the intelligence spine. */
  connectivity: readonly SourceConnectivity[];
  /** Validated launch URLs from `resolveHandoffLaunchUrls`. */
  launchUrls?: Partial<Record<HandoffProvider, string>>;
  /** Pairing facts for NIL Roster, when they could be read. */
  nilRoster?: NilRosterPairing | null;
  /**
   * A Vanta assessment or movement activity already established as relevant.
   * Absent means no Vanta card: "go look at Vanta" is not a task.
   */
  vantaActivity?: ConcreteActivity | null;
  /** A specific Today / question / lesson flow in Secrets to Athleticism. */
  secretsLesson?: ConcreteActivity | null;
  /**
   * A specific athlete-portal task in NIL Base.
   *
   * Both this *and* a configured specific task URL are required. NIL Base is
   * school-, sponsor-, and compliance-side operations software; its generic home
   * is never an athlete destination.
   */
  nilBaseTask?: ConcreteActivity | null;
  /** A named NIL Roster opportunity awaiting the athlete's revision. */
  nilRosterOpportunity?: ConcreteActivity | null;
}

/** Spine labels that mean "a linked result for this athlete exists". */
function projectConnection(
  provider: HandoffProvider,
  connectivity: readonly SourceConnectivity[],
): { status: HandoffConnectionStatus; detail: string; reportCount: number } {
  const source = connectivity.find((item) => item.sourceApp === provider);

  /*
   * A provider the spine does not track has no ingest contract, identity
   * mapping, or sender in this repository. That is `planned` — which is a
   * statement about this repository, not about whether the product exists.
   */
  if (!source) {
    return {
      status: "planned",
      detail:
        "Athlete Houze has no integration with this product yet, so there is nothing to connect to your account.",
      reportCount: 0,
    };
  }

  if (source.status === "Connected") {
    return { status: "connected", detail: source.reason, reportCount: source.reportCount };
  }

  if (source.status === "Planned") {
    return { status: "planned", detail: source.reason, reportCount: source.reportCount };
  }

  /*
   * Everything else reaches the athlete as Not connected. `Disabled`,
   * `Session-only`, and `Preview` describe deployment and product internals; an
   * athlete asking whether their result comes back needs the answer, and
   * `detail` carries the mechanism in prose.
   */
  return {
    status: "not_connected",
    detail: source.reason,
    reportCount: source.reportCount,
  };
}

function returnFields(launchUrl: string | null, providerLabel: string): {
  returnBehavior: HandoffReturnBehavior;
  returnInstruction: string;
} {
  if (launchUrl) {
    return {
      returnBehavior: "new_tab_houze_stays_open",
      returnInstruction: `Open task opens ${providerLabel} in a new tab. Athlete Houze stays open in this tab — switch back to it when you are done.`,
    };
  }
  return {
    returnBehavior: "manual_return_no_link_available",
    returnInstruction: `You are not leaving Athlete Houze. There is no link to open, so do this in ${providerLabel} on your own device and come back to this page.`,
  };
}

interface HandoffDraft {
  provider: HandoffProvider;
  taskType: HandoffTaskType;
  activity: ConcreteActivity;
  syncExplanation: string;
  completionEvidence: HandoffCompletionEvidence;
  manualFallback: string;
}

function assemble(
  draft: HandoffDraft,
  connection: { status: HandoffConnectionStatus; detail: string },
  launchUrl: string | null,
): EcosystemHandoff {
  const providerLabel = HANDOFF_PROVIDER_LABELS[draft.provider];
  return {
    id: `${draft.provider}:${draft.taskType}`,
    provider: draft.provider,
    providerLabel,
    taskType: draft.taskType,
    taskLabel: draft.activity.taskLabel,
    reason: draft.activity.reason,
    completionDefinition: draft.activity.completionDefinition,
    estimatedTime: draft.activity.estimatedTime ?? null,
    connectionStatus: connection.status,
    connectionDetail: connection.detail,
    syncExplanation: draft.syncExplanation,
    launchUrl,
    manualFallback: launchUrl ? null : draft.manualFallback,
    ...returnFields(launchUrl, providerLabel),
    completionEvidence: draft.completionEvidence,
  };
}

/**
 * Sync copy for a provider whose results would arrive as linked reports.
 *
 * Connected plus at least one linked report is the only case that may say
 * results already come back. Anything else says nothing comes back — including
 * a provider whose ingest is wired in code but has never delivered for this
 * athlete, because code existing is not a result arriving.
 */
function reportBackedSyncExplanation(
  providerLabel: string,
  what: string,
  connection: { status: HandoffConnectionStatus; reportCount: number },
): { syncExplanation: string; completionEvidence: HandoffCompletionEvidence } {
  if (connection.status === "connected" && connection.reportCount > 0) {
    return {
      syncExplanation: `${what} already reaches Athlete Houze — ${connection.reportCount} linked ${connection.reportCount === 1 ? "report" : "reports"} from ${providerLabel} are attached to your account, and this one is attached the same way. It can take a little while to show up.`,
      completionEvidence: "linked_production_report",
    };
  }
  return {
    syncExplanation: `Nothing comes back automatically. Athlete Houze has no linked ${providerLabel} result for you, so what you do there stays in ${providerLabel}. Write your numbers down if you want them here sooner.`,
    completionEvidence: "athlete_self_report_only",
  };
}

export function buildEcosystemHandoffs(
  context: EcosystemHandoffContext,
): EcosystemHandoffPlan {
  const handoffs: EcosystemHandoff[] = [];
  const suppressed: HandoffSuppression[] = [];
  const launchUrls = context.launchUrls ?? {};

  // ---- GameSpeed ---------------------------------------------------------
  // The one task that can be described generically and truthfully: a baseline
  // exists so later rounds have something to compare against.
  const gamespeed = projectConnection("gamespeed", context.connectivity);
  if (gamespeed.reportCount > 0) {
    suppressed.push({
      provider: "gamespeed",
      reason: "already_done",
      detail:
        "A linked GameSpeed result already exists for this athlete, so a baseline is no longer the first task.",
    });
  } else {
    handoffs.push(
      assemble(
        {
          provider: "gamespeed",
          taskType: "baseline_measurement",
          activity: {
            taskLabel: "Run your GameSpeed baseline",
            reason:
              "You have no decision-speed or reaction measurement yet, so nothing you do later has a starting point to be compared against. A baseline is the cheapest way to make your own progress readable.",
            completionDefinition:
              "You have finished the baseline round in GameSpeed and can see your own score on its results screen.",
            estimatedTime: "10 minutes",
          },
          ...reportBackedSyncExplanation(
            "GameSpeed",
            "Your completed rounds",
            gamespeed,
          ),
          manualFallback:
            "Open GameSpeed on your own device and run the baseline round there. Write your score down — you can add it to Athlete Houze yourself, and it is still a real starting point even though it did not arrive automatically.",
        },
        gamespeed,
        launchUrls.gamespeed ?? null,
      ),
    );
  }

  // ---- Vanta ------------------------------------------------------------
  // Only when a concrete activity is relevant. There is no generic Vanta task.
  const vanta = projectConnection("vanta", context.connectivity);
  if (!context.vantaActivity) {
    suppressed.push({
      provider: "vanta",
      reason: "no_concrete_activity",
      detail:
        "No specific Vanta assessment or movement activity is relevant for this athlete right now. Vanta is not offered as something to go browse.",
    });
  } else {
    handoffs.push(
      assemble(
        {
          provider: "vanta",
          taskType: "assessment_activity",
          activity: context.vantaActivity,
          ...reportBackedSyncExplanation(
            "Vanta",
            "Your assessment results",
            vanta,
          ),
          manualFallback:
            "Do this assessment at your Vanta session or on your own device. Nothing opens from here, so note the date you completed it and come back to this page.",
        },
        vanta,
        launchUrls.vanta ?? null,
      ),
    );
  }

  // ---- NIL Roster -------------------------------------------------------
  // Pairing status decides the task. An unpaired account gets no card at all:
  // sending an athlete to edit a profile Houze has no link to would produce
  // work that quietly goes nowhere.
  const nilRoster = projectConnection("nil_roster", context.connectivity);
  const pairingStatus = context.nilRoster?.status ?? null;

  if (pairingStatus === "pending") {
    handoffs.push(
      assemble(
        {
          provider: "nil_roster",
          taskType: "account_pairing",
          activity: {
            taskLabel: "Redeem your Athlete Houze pairing code in NIL Roster",
            reason:
              "You started linking NIL Roster and the code has not been redeemed yet. Until it is, nothing you update over there can be attached to you here.",
            completionDefinition:
              "NIL Roster confirms the code was accepted, and this page shows NIL Roster as Connected after its first update arrives.",
            estimatedTime: "5 minutes",
          },
          syncExplanation:
            "Not yet. Redeeming the code is what makes a connection possible — it does not by itself send anything. Your opportunity updates start arriving only after NIL Roster delivers its first real update for your linked account.",
          completionEvidence: "linked_production_report",
          manualFallback:
            "Sign in to NIL Roster on your own device and enter the pairing code from your Athlete Houze integrations panel. Come back to this page to confirm the status changed.",
        },
        nilRoster,
        launchUrls.nil_roster ?? null,
      ),
    );
  } else if (nilRoster.status === "connected") {
    const activity: ConcreteActivity = context.nilRosterOpportunity ?? {
      taskLabel: "Update your approved NIL Roster profile information",
      reason:
        "Your NIL Roster account is linked and delivering updates, so corrections you make there are reflected in Athlete Houze instead of being retyped in two places.",
      completionDefinition:
        "You have saved your changes in NIL Roster and its own screen shows the updated values.",
      estimatedTime: "10 minutes",
    };
    handoffs.push(
      assemble(
        {
          provider: "nil_roster",
          taskType: context.nilRosterOpportunity
            ? "opportunity_update"
            : "profile_update",
          activity,
          syncExplanation: `Yes, for the information you already approved for sharing. Your linked NIL Roster account has delivered ${nilRoster.reportCount} production ${nilRoster.reportCount === 1 ? "update" : "updates"}, and this change arrives the same way. Opportunity activity is not athletic merit or guaranteed earnings.`,
          completionEvidence: "linked_production_report",
          manualFallback:
            "Sign in to NIL Roster on your own device and save your changes there. They will still arrive here through your linked account.",
        },
        nilRoster,
        launchUrls.nil_roster ?? null,
      ),
    );
  } else {
    suppressed.push({
      provider: "nil_roster",
      reason: "no_pairing",
      detail:
        "No consented NIL Roster account is linked to this athlete. Link accounts from the Athlete Houze integrations panel first — work done in NIL Roster before that cannot be attached to you.",
    });
  }

  // ---- Secrets to Athleticism -------------------------------------------
  // Pairing-ready learning completions. A lesson card is still not proof that
  // a result arrived, and private coaching material is never the payload.
  if (!context.secretsLesson) {
    suppressed.push({
      provider: "secrets_to_athleticism",
      reason: "no_concrete_activity",
      detail:
        "No specific Today, question, or lesson flow is queued for this athlete. Secrets to Athleticism is not offered as a general app to explore.",
    });
  } else {
    const secrets = projectConnection(
      "secrets_to_athleticism",
      context.connectivity,
    );
    const backed = reportBackedSyncExplanation(
      "Secrets of Athleticism",
      "Only a consented learning completion",
      secrets,
    );
    handoffs.push(
      assemble(
        {
          provider: "secrets_to_athleticism",
          taskType: "lesson_flow",
          activity: context.secretsLesson,
          syncExplanation: `${backed.syncExplanation} Coaching conversations, journals, and camera media stay in Secrets of Athleticism.`,
          completionEvidence: backed.completionEvidence,
          manualFallback:
            "Open Secrets of Athleticism on your own device, finish this lesson, and confirm sharing if you want the completion recorded here.",
        },
        secrets,
        launchUrls.secrets_to_athleticism ?? null,
      ),
    );
  }

  // ---- NIL Base ---------------------------------------------------------
  // Requires BOTH a specific athlete-portal task and a configured specific task
  // URL. The generic NIL Base home is never exposed as an athlete app: it is
  // school-, sponsor-, and compliance-side operations software.
  const nilBaseUrl = launchUrls.nil_base ?? null;
  if (!context.nilBaseTask) {
    suppressed.push({
      provider: "nil_base",
      reason: "no_concrete_activity",
      detail:
        "NIL Base is school, sponsor, and compliance operations software. It is exposed to an athlete only for a specific athlete-portal task, never as an app to explore.",
    });
  } else if (!nilBaseUrl) {
    suppressed.push({
      provider: "nil_base",
      reason: "no_specific_task_url",
      detail:
        "A specific NIL Base athlete-portal task URL is not configured. Without one there is no athlete destination, and the NIL Base home is not a substitute.",
    });
  } else {
    const nilBase = projectConnection("nil_base", context.connectivity);
    handoffs.push(
      assemble(
        {
          provider: "nil_base",
          taskType: "portal_task",
          activity: context.nilBaseTask,
          syncExplanation:
            "No. NIL Base has no integration with Athlete Houze yet, so nothing you do there comes back on its own. Whoever asked you to do this will see it in NIL Base.",
          completionEvidence: "none",
          manualFallback:
            "Ask the person who requested this for the direct link to your NIL Base task.",
        },
        nilBase,
        nilBaseUrl,
      ),
    );
  }

  return { handoffs, suppressed };
}

/**
 * The single handoff that may be emphasized as the athlete's next step.
 *
 * Deliberately conservative: only a first measurement or an already-relevant
 * assessment is allowed to be *the* next step. Pairing, profile edits, lessons,
 * and portal errands are real tasks but never outrank the athlete's own work,
 * so they are offered as supporting cards instead of promoted.
 */
const PRIMARY_ELIGIBLE_TASK_TYPES: readonly HandoffTaskType[] = [
  "baseline_measurement",
  "assessment_activity",
];

export function primaryEligibleHandoff(
  plan: EcosystemHandoffPlan,
): EcosystemHandoff | null {
  return (
    plan.handoffs.find((handoff) =>
      PRIMARY_ELIGIBLE_TASK_TYPES.includes(handoff.taskType),
    ) ?? null
  );
}
