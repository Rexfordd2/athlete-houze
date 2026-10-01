import type {
  CompletionGroupId,
  DismissalPolicy,
  EnrichmentPriority,
  GraphVisibility,
  ProgressiveModule,
  RepromptPolicy,
  RequirementLevel,
  TriggerKey,
} from "./types";

export interface RequestTemplate {
  module: ProgressiveModule;
  attributeKey: string;
  domain: string;
  visibility: GraphVisibility;
  headline: string;
  why: string;
  improves: CompletionGroupId[];
  estimatedMinutes: number;
  requirement: RequirementLevel;
  dismissal: DismissalPolicy;
  reprompt: RepromptPolicy;
  priority: EnrichmentPriority;
  triggerKey: TriggerKey;
}

export const COMPLETION_GROUP_LABELS: Record<CompletionGroupId, string> = {
  match_quality: "Match quality",
  contact_readiness: "Contact readiness",
  passport_readiness: "Passport readiness",
  academic_readiness: "Academic readiness",
  support_team_alignment: "Support team",
  journey_understanding: "Journey",
};

export const MODULE_LABELS: Record<ProgressiveModule, string> = {
  athletic_fit: "Athletic fit",
  academic_fit: "Academic fit",
  geo_practical_fit: "Geographic fit",
  recruiting_proof: "Recruiting proof",
  journey_context: "Journey context",
  guardian_participation: "Guardian participation",
  coach_verification: "Coach verification",
};

/** Surface order when multiple triggers fire (docs §6.2). */
export const TRIGGER_SURFACE_ORDER: TriggerKey[] = [
  "minor_saving_or_sharing_profile",
  "suspected_barrier",
  "missing_film",
  "proof_gap_next_action",
  "school_selected_for_outreach",
  "missing_gpa_for_academic_fit",
  "coach_verification_needed",
  "new_position",
  "declining_consistency",
  "guardian_invited_incomplete",
  "passport_publish_incomplete",
  "radius_unknown_national",
  "intake_complete_idle",
];

export const REPROMPT_DAYS: Record<
  Extract<RepromptPolicy, "r3d" | "r7d" | "r14d" | "r28d">,
  number
> = {
  r3d: 3,
  r7d: 7,
  r14d: 14,
  r28d: 28,
};

export function requestIdentity(
  module: ProgressiveModule,
  attributeKey: string,
  triggerKey: TriggerKey,
  schoolId?: string | null,
): string {
  const school = schoolId ? `:school:${schoolId}` : "";
  return `${module}:${attributeKey}:${triggerKey}${school}`;
}

export function templateForTrigger(trigger: TriggerKey): RequestTemplate {
  switch (trigger) {
    case "missing_film":
    case "proof_gap_next_action":
      return {
        module: "recruiting_proof",
        attributeKey: "film_status",
        domain: "opportunity_identity",
        visibility: "support_team",
        headline: "Add film status or a public film link",
        why: "Your board can move forward, but coaches evaluate athletes with visible proof. “No film yet” is honest and still useful.",
        improves: ["contact_readiness", "passport_readiness"],
        estimatedMinutes: 2,
        requirement: "required_for_action",
        dismissal: "soft_dismiss",
        reprompt: "r3d",
        priority: "high",
        triggerKey: trigger,
      };
    case "school_selected_for_outreach":
      return {
        module: "recruiting_proof",
        attributeKey: "outreach_proof_gaps",
        domain: "opportunity_identity",
        visibility: "support_team",
        headline: "Finish proof before drafting outreach",
        why: "You selected a school for outreach drafting. Missing film or academics makes the draft weaker and less honest.",
        improves: ["contact_readiness", "academic_readiness"],
        estimatedMinutes: 3,
        requirement: "required_for_action",
        dismissal: "soft_dismiss",
        reprompt: "r7d",
        priority: "high",
        triggerKey: trigger,
      };
    case "missing_gpa_for_academic_fit":
      return {
        module: "academic_fit",
        attributeKey: "gpa_band",
        domain: "academic_life_stability",
        visibility: "athlete_and_guardian",
        headline: "Add a GPA range or skip for this season",
        why: "Academic fit conversations work better with a range — or an explicit skip so we don’t guess.",
        improves: ["academic_readiness", "contact_readiness"],
        estimatedMinutes: 0.5,
        requirement: "required_for_action",
        dismissal: "season_skip",
        reprompt: "r7d",
        priority: "medium",
        triggerKey: trigger,
      };
    case "new_position":
      return {
        module: "athletic_fit",
        attributeKey: "position_craft_note",
        domain: "sport_skill_iq",
        visibility: "coach_relevant",
        headline: "Update athletic fit for your new position",
        why: "Your position changed. Size and craft notes from the old position may not apply.",
        improves: ["match_quality", "journey_understanding"],
        estimatedMinutes: 2,
        requirement: "optional",
        dismissal: "soft_dismiss",
        reprompt: "on_trigger",
        priority: "medium",
        triggerKey: trigger,
      };
    case "declining_consistency":
      return {
        module: "journey_context",
        attributeKey: "weekly_habit_adherence_ordinal",
        domain: "mindset_behavior",
        visibility: "athlete_and_guardian",
        headline: "What changed in your weekly rhythm?",
        why: "Journey signals look less consistent than before. Naming a barrier helps the next action stay realistic.",
        improves: ["journey_understanding", "support_team_alignment"],
        estimatedMinutes: 2,
        requirement: "optional",
        dismissal: "soft_dismiss",
        reprompt: "r14d",
        priority: "medium",
        triggerKey: trigger,
      };
    case "suspected_barrier":
      return {
        module: "geo_practical_fit",
        attributeKey: "barrier_tag",
        domain: "academic_life_stability",
        visibility: "athlete_and_guardian",
        headline: "Capture a practical barrier",
        why: "Something may be blocking progress (travel, cost, academics, schedule). Logging it prevents empty next steps.",
        improves: ["match_quality", "journey_understanding"],
        estimatedMinutes: 2,
        requirement: "optional",
        dismissal: "soft_dismiss",
        reprompt: "on_barrier_open",
        priority: "high",
        triggerKey: trigger,
      };
    case "minor_saving_or_sharing_profile":
      return {
        module: "guardian_participation",
        attributeKey: "guardian_path",
        domain: "opportunity_identity",
        visibility: "athlete_and_guardian",
        headline: "Involve a parent/guardian before sharing",
        why: "Youth profiles need family visibility before share links or publish attempts. We do not ask for parent phone numbers here.",
        improves: ["support_team_alignment", "passport_readiness"],
        estimatedMinutes: 2,
        requirement: "required",
        dismissal: "action_blocked_ack",
        reprompt: "before_share",
        priority: "urgent",
        triggerKey: trigger,
      };
    case "coach_verification_needed":
      return {
        module: "coach_verification",
        attributeKey: "coach_confirmation",
        domain: "sport_skill_iq",
        visibility: "coach_relevant",
        headline: "Request coach confirmation",
        why: "You’re treating athletic claims as share-ready. Coach confirmation keeps proof honest — it does not promise recruiting outcomes.",
        improves: ["passport_readiness", "contact_readiness"],
        estimatedMinutes: 3,
        requirement: "required_for_action",
        dismissal: "soft_dismiss",
        reprompt: "r14d",
        priority: "medium",
        triggerKey: trigger,
      };
    case "intake_complete_idle":
      return {
        module: "athletic_fit",
        attributeKey: "height_in",
        domain: "physical_capacity",
        visibility: "support_team",
        headline: "Add height to sharpen match context",
        why: "Your board is built. Optional size context improves how we explain fit — it does not change contact-engine ranking by itself.",
        improves: ["match_quality"],
        estimatedMinutes: 0.5,
        requirement: "optional",
        dismissal: "soft_dismiss",
        reprompt: "r14d",
        priority: "low",
        triggerKey: trigger,
      };
    case "radius_unknown_national":
      return {
        module: "geo_practical_fit",
        attributeKey: "travel_radius",
        domain: "opportunity_identity",
        visibility: "support_team",
        headline: "Clarify how far you can travel",
        why: "You noted staying close to home, but search radius is still open. A radius preference improves practical shortlist interpretation.",
        improves: ["match_quality"],
        estimatedMinutes: 1,
        requirement: "optional",
        dismissal: "soft_dismiss",
        reprompt: "r28d",
        priority: "low",
        triggerKey: trigger,
      };
    case "guardian_invited_incomplete":
      return {
        module: "guardian_participation",
        attributeKey: "guardian_follow_up",
        domain: "opportunity_identity",
        visibility: "athlete_and_guardian",
        headline: "Follow up on guardian participation",
        why: "A parent/guardian invite is still open. Family review helps support-team alignment without collecting private phone numbers in this form.",
        improves: ["support_team_alignment"],
        estimatedMinutes: 2,
        requirement: "optional",
        dismissal: "soft_dismiss",
        reprompt: "r7d",
        priority: "medium",
        triggerKey: trigger,
      };
    case "passport_publish_incomplete":
      return {
        module: "recruiting_proof",
        attributeKey: "proof_package_ready",
        domain: "opportunity_identity",
        visibility: "support_team",
        headline: "Check proof package readiness",
        why: "You’re in the passport builder. Confirm whether proof is organized before treating anything as publish-ready.",
        improves: ["passport_readiness"],
        estimatedMinutes: 1,
        requirement: "optional",
        dismissal: "soft_dismiss",
        reprompt: "on_trigger",
        priority: "medium",
        triggerKey: trigger,
      };
  }
}
