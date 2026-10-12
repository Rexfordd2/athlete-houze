/**
 * The External Task Handoff Contract.
 *
 * Athlete Houze is the ecosystem home. When a task is genuinely completed in
 * another product, the athlete leaves only after this model has answered five
 * questions in the surface they are standing on:
 *
 *   1. WHY am I being sent there      -> `reason`
 *   2. WHAT exactly will I do         -> `taskLabel` + `taskType`
 *   3. HOW do I know I am finished    -> `completionDefinition`
 *   4. WILL the result come back      -> `connectionStatus` + `syncExplanation`
 *   5. HOW do I return                -> `returnBehavior` + `returnInstruction`
 *
 * Every one of those fields is required. A handoff cannot be constructed with
 * four of the five answers, which is the point: an unanswerable question means
 * the task is not ready to be offered, not that the athlete should guess.
 *
 * Provider identity and connection truth are NOT re-declared here. `provider`
 * is a subset of `IntegrationProvider` from `@/lib/integrations/registry`, and
 * `connectionStatus` is projected from the per-athlete `SourceConnectivity`
 * that `@/lib/intelligence-spine/connectivity` already computes. This is a
 * presentation contract over those registries, not a competing one.
 *
 * Client-safe: types and constants only, no database or server imports.
 */

import type { IntegrationProvider } from "@/lib/integrations/registry";

/**
 * Providers an athlete can be handed off to.
 *
 * Narrower than `IntegrationProvider` on purpose. First-party surfaces
 * (`athlete_houze`, `recruiting_board`, `recruiting_fitmap`) are not handoffs —
 * they are Houze, and sending an athlete "out" to them would be a lie. The
 * compile-time constraint below keeps this list honest if the registry changes.
 */
export const HANDOFF_PROVIDERS = [
  "vanta",
  "gamespeed",
  "nil_roster",
  "nil_base",
  "secrets_to_athleticism",
] as const;

export type HandoffProvider = (typeof HANDOFF_PROVIDERS)[number];

/**
 * Providers that exist in the canonical integration registry.
 *
 * `secrets_to_athleticism` is deliberately absent from that registry: it has no
 * ingest contract, no identity mapping, and no sender. It is an external tool,
 * so it is excluded here rather than added to the registry to make a type fit.
 */
export type RegisteredHandoffProvider = Extract<
  HandoffProvider,
  IntegrationProvider
>;

export const HANDOFF_PROVIDER_LABELS: Record<HandoffProvider, string> = {
  vanta: "Vanta",
  gamespeed: "GameSpeed",
  nil_roster: "NIL Roster",
  nil_base: "NIL Base",
  secrets_to_athleticism: "Secrets to Athleticism",
};

/**
 * What kind of work the athlete is being sent to do.
 *
 * Named after the athlete's activity rather than the provider's feature, so a
 * card cannot describe a task in a vendor's vocabulary.
 */
export const HANDOFF_TASK_TYPES = [
  /** A first measurement, so later measurements have something to compare to. */
  "baseline_measurement",
  /** A specific, already-relevant assessment or movement activity. */
  "assessment_activity",
  /** One correction or retry after a reviewed movement finding. */
  "correction_retry",
  /** Recapture or review when evidence is stale, missing, or conflicting. */
  "recapture_review",
  /** Complete or correct profile information the athlete already approved. */
  "profile_update",
  /** Respond to or revise a named opportunity. */
  "opportunity_update",
  /** Finish linking accounts so results can be attached to this athlete. */
  "account_pairing",
  /** Work through a specific lesson, question, or daily flow. */
  "lesson_flow",
  /** A specific task inside an athlete-facing portal. */
  "portal_task",
] as const;

export type HandoffTaskType = (typeof HANDOFF_TASK_TYPES)[number];

/**
 * Athlete-specific connection state, projected from `SourceConnectivity`.
 *
 * `connected` is a projection of the spine's Connected label and nothing else.
 * `human_guided` is the spine's Disabled or Human guided label: the athlete
 * can still do the task by hand, and the result does not sync. `planned` means
 * no integration exists in this repository at all. It is never derived from a
 * provider having a live website.
 */
export type HandoffConnectionStatus =
  | "connected"
  | "not_connected"
  | "human_guided"
  | "planned";

export const HANDOFF_CONNECTION_LABELS: Record<
  HandoffConnectionStatus,
  string
> = {
  connected: "Connected",
  not_connected: "Not connected",
  human_guided: "Human guided",
  planned: "Planned",
};

/**
 * Who performs the next development task.
 *
 * A minor with a guardian on file is `athlete_with_guardian`: the athlete does
 * the rep, with the guardian. It is not "the guardian does it instead."
 */
export type HandoffActor =
  | "athlete"
  | "athlete_with_guardian"
  | "guardian"
  | "coach";

export const HANDOFF_ACTOR_LABELS: Record<HandoffActor, string> = {
  athlete: "You",
  athlete_with_guardian: "You, with your guardian",
  guardian: "Your guardian",
  coach: "Your coach",
};

export type HandoffEvidenceFreshness =
  | "fresh"
  | "stale"
  | "missing"
  | "conflicting";

export const HANDOFF_FRESHNESS_LABELS: Record<HandoffEvidenceFreshness, string> = {
  fresh: "Fresh",
  stale: "Stale",
  missing: "Missing",
  conflicting: "Conflicting",
};

/**
 * Why this task, tied to a source the spine already stored.
 *
 * Optional on the handoff type so older cards still typecheck. Every
 * development task sets it. It never carries a raw media URL.
 */
export interface HandoffEvidence {
  sourceLabel: string;
  /** ISO time of the evidence, or null when nothing dated is on file. */
  observedAt: string | null;
  freshness: HandoffEvidenceFreshness;
  uncertainty: string;
  actor: HandoffActor;
}

/**
 * A linked report that is already on file. A self-report never creates one.
 *
 * `stale` is history, not current completion.
 */
export interface DevelopmentHistoryEntry {
  id: string;
  provider: "gamespeed" | "vanta";
  label: string;
  observedAt: string;
  standing: "verified" | "stale";
}

/**
 * How the athlete gets back to Athlete Houze.
 *
 * `new_tab_houze_stays_open` is the default because it is the only option that
 * guarantees an answer to "how do I return" without relying on the external
 * product to send the athlete anywhere.
 */
export type HandoffReturnBehavior =
  | "new_tab_houze_stays_open"
  | "manual_return_no_link_available";

/**
 * Completion evidence Athlete Houze can actually observe.
 *
 * This is the field that stops a return from silently marking work done. An
 * athlete saying "I did it" is `athlete_self_report_only`, and a self report is
 * never upgraded into proof that a result arrived.
 */
export type HandoffCompletionEvidence =
  /** A linked production report for this athlete would confirm completion. */
  | "linked_production_report"
  /** Houze can only record that the athlete said they finished. */
  | "athlete_self_report_only"
  /** Houze cannot observe completion at all. */
  | "none";

export interface EcosystemHandoff {
  /** Stable id, so analytics and tests can name one card. */
  id: string;
  provider: HandoffProvider;
  providerLabel: string;
  taskType: HandoffTaskType;
  /** WHAT: the concrete action, in the athlete's words. */
  taskLabel: string;
  /** WHY: why this task, for this athlete, now. */
  reason: string;
  /** HOW I know I am finished: observable from where the athlete stands. */
  completionDefinition: string;
  /** Optional, because an honest unknown beats an invented number. */
  estimatedTime: string | null;
  /** WILL it sync: athlete-specific, never provider-wide. */
  connectionStatus: HandoffConnectionStatus;
  /** Why the connection status is what it is. Carried through from the spine. */
  connectionDetail: string;
  /** WILL it sync, in plain language. Must not promise unproven sync. */
  syncExplanation: string;
  /**
   * Validated absolute https URL, or null.
   *
   * Null is a first-class state, not an error. Nothing in this repository
   * configures an external product URL, so null is the *default*, and a null
   * launch URL must produce `manualFallback` instead of a dead button.
   */
  launchUrl: string | null;
  /** Required whenever `launchUrl` is null: what to do without the link. */
  manualFallback: string | null;
  /** HOW I return. */
  returnBehavior: HandoffReturnBehavior;
  returnInstruction: string;
  completionEvidence: HandoffCompletionEvidence;
  /**
   * Source, date, freshness, uncertainty, and actor for a development task.
   * Absent on pairing, profile, lesson, and portal cards.
   */
  evidence?: HandoffEvidence | null;
  /**
   * Schedule or academic timing only. Never a priority, a rank, or a health note.
   */
  timingNote?: string | null;
  /** Linked reports that led here. Refresh recomputes this from those reports. */
  verifiedHistory?: DevelopmentHistoryEntry[];
}

/** True when this card can actually send the athlete somewhere. */
export function isLaunchable(handoff: EcosystemHandoff): boolean {
  return typeof handoff.launchUrl === "string" && handoff.launchUrl.length > 0;
}

/**
 * Whether marking this task complete may advance anything in Athlete Houze.
 *
 * Always false. A self report and an unobservable task are both recorded as
 * "the athlete said they finished", and neither is evidence that a result
 * arrived. Kept as a named function rather than an inline `false` so the
 * intent is greppable and the acceptance test can assert the rule itself.
 */
export function selfReportCompletesHouzeWork(_handoff: EcosystemHandoff): false {
  return false;
}

/**
 * Structural check that a handoff answers all five questions.
 *
 * Types already require the fields; this catches an empty string, which is the
 * way a missing answer actually reaches a card at runtime.
 */
export function missingHandoffAnswers(handoff: EcosystemHandoff): string[] {
  const missing: string[] = [];
  if (!handoff.reason.trim()) missing.push("reason");
  if (!handoff.taskLabel.trim()) missing.push("taskLabel");
  if (!handoff.completionDefinition.trim()) missing.push("completionDefinition");
  if (!handoff.syncExplanation.trim()) missing.push("syncExplanation");
  if (!handoff.returnInstruction.trim()) missing.push("returnInstruction");
  if (!isLaunchable(handoff) && !handoff.manualFallback?.trim()) {
    missing.push("manualFallback");
  }
  if (handoff.evidence) {
    if (!handoff.evidence.sourceLabel.trim()) missing.push("evidence.sourceLabel");
    if (!handoff.evidence.uncertainty.trim()) missing.push("evidence.uncertainty");
    if (!handoff.evidence.freshness) missing.push("evidence.freshness");
    if (!handoff.evidence.actor) missing.push("evidence.actor");
  }
  return missing;
}
