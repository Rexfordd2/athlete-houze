export const ATHLETE_DRAFT_TRIGGERS = [
  "new_game_completed",
  "new_game_film",
  "new_highlight",
  "new_verified_stat",
  "new_measurable",
  "new_academic_update",
  "new_award",
  "new_role_change",
  "new_position_change",
  "new_profile_proof",
] as const;

export const PROGRAM_DRAFT_TRIGGERS = [
  "head_coach_change",
  "coordinator_change",
  "position_coach_change",
  "conference_change",
  "division_change",
  "scheme_evidence_change",
  "roster_change",
  "position_opportunity_change",
  "recruiting_questionnaire_change",
  "camp_announced",
  "visit_event_announced",
] as const;

export const RELATIONSHIP_DRAFT_TRIGGERS = [
  "coach_reply_logged",
  "film_requested",
  "transcript_requested",
  "questionnaire_requested",
  "camp_invite",
  "visit_invite",
  "followup_due",
  "no_response_window",
] as const;

export const DRAFT_TRIGGER_TYPES = [
  ...ATHLETE_DRAFT_TRIGGERS,
  ...PROGRAM_DRAFT_TRIGGERS,
  ...RELATIONSHIP_DRAFT_TRIGGERS,
] as const;

export type DraftTriggerType = (typeof DRAFT_TRIGGER_TYPES)[number];

export const DRAFT_TRIGGER_STATUSES = [
  "suggested",
  "editing",
  "ready_to_copy",
  "copied",
  "dismissed",
  "superseded",
] as const;

export type DraftTriggerStatus = (typeof DRAFT_TRIGGER_STATUSES)[number];

export const DRAFT_TRIGGER_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000;

export const BANNED_DRAFT_PHRASES = [
  "you are a perfect fit",
  "this school needs you",
  "they are very interested",
  "you will play early",
];

export type DraftTriggerSuggestion = {
  id: string;
  athleteId: string;
  sessionId: string;
  organizationId: string;
  organizationName: string;
  triggerType: DraftTriggerType;
  triggerFamily: "athlete" | "program" | "relationship";
  triggerDate: string;
  fingerprint: string;
  whyThisDraftExists: string;
  supportingClaims: string[];
  draftText: string;
  claimsLedger: Record<string, unknown>;
  status: DraftTriggerStatus;
  researchOnly: boolean;
  createdAt: string;
  updatedAt: string;
};

export type DraftTriggerInput = {
  athleteId: string;
  sessionId: string;
  organizationId: string;
  organizationName: string;
  triggerType: DraftTriggerType;
  triggerDate: string;
  verifiedClaims?: string[];
  unverifiedClaims?: string[];
  fitContext?: {
    footballFit?: string | null;
    evidenceCoverage?: number | null;
    positionOpportunity?: string | null;
    recruitingMomentum?: number | null;
  };
  now?: Date;
};

export function triggerFamily(type: DraftTriggerType): DraftTriggerSuggestion["triggerFamily"] {
  if ((ATHLETE_DRAFT_TRIGGERS as readonly string[]).includes(type)) return "athlete";
  if ((PROGRAM_DRAFT_TRIGGERS as readonly string[]).includes(type)) return "program";
  return "relationship";
}

export function draftFingerprint(input: {
  athleteId: string;
  organizationId: string;
  family: DraftTriggerSuggestion["triggerFamily"];
  triggerType: DraftTriggerType;
}): string {
  return `${input.athleteId}::${input.organizationId}::${input.family}::${input.triggerType}`;
}

export function containsBannedDraftPhrase(text: string): boolean {
  const lower = text.toLowerCase();
  return BANNED_DRAFT_PHRASES.some((phrase) => lower.includes(phrase));
}

export function buildDraftText(input: DraftTriggerInput): { text: string; researchOnly: boolean } {
  const verified = (input.verifiedClaims ?? []).filter(Boolean);
  const unverified = (input.unverifiedClaims ?? []).filter(Boolean);
  const researchOnly = verified.length === 0 && unverified.length > 0;
  const why = triggerWhy(input.triggerType);
  const lines = [
    `Hello — I wanted to share an update after ${why}.`,
    verified.length
      ? `Verified notes I can share: ${verified.join("; ")}.`
      : "I do not have additional verified claims to add yet.",
  ];
  if (researchOnly) {
    lines.push(
      "Some program notes are still unverified research only and need confirmation before they belong in outreach.",
    );
  }
  if (input.fitContext?.evidenceCoverage != null) {
    lines.push(
      `FitMap evidence coverage on file is ${Math.round(input.fitContext.evidenceCoverage * 100)}%. That is coverage, not a prediction.`,
    );
  }
  lines.push("Athlete Houze does not send this message. I will copy and send it myself if I choose to.");
  const text = lines.join(" ");
  if (containsBannedDraftPhrase(text)) {
    return {
      text: "A draft could not be created from the stored claims without banned recruiting language. Review the evidence and write your own copy.",
      researchOnly: true,
    };
  }
  return { text, researchOnly };
}

export function triggerWhy(type: DraftTriggerType): string {
  const labels: Record<DraftTriggerType, string> = {
    new_game_completed: "a newly completed game",
    new_game_film: "new game film",
    new_highlight: "a new highlight",
    new_verified_stat: "a newly verified stat",
    new_measurable: "a new measurable",
    new_academic_update: "an academic update",
    new_award: "a new award",
    new_role_change: "a role change",
    new_position_change: "a position change",
    new_profile_proof: "new profile proof",
    head_coach_change: "a verified head-coach change",
    coordinator_change: "a verified coordinator change",
    position_coach_change: "a verified position-coach change",
    conference_change: "a conference change",
    division_change: "a division change",
    scheme_evidence_change: "updated scheme evidence",
    roster_change: "a roster change",
    position_opportunity_change: "updated position-opportunity evidence",
    recruiting_questionnaire_change: "a recruiting-questionnaire update",
    camp_announced: "a camp announcement",
    visit_event_announced: "a visit-event announcement",
    coach_reply_logged: "a logged coach reply",
    film_requested: "a film request",
    transcript_requested: "a transcript request",
    questionnaire_requested: "a questionnaire request",
    camp_invite: "a camp invite",
    visit_invite: "a visit invite",
    followup_due: "a follow-up window",
    no_response_window: "a no-response window",
  };
  return labels[type];
}

export function shouldAcceptTrigger(input: {
  existing: DraftTriggerSuggestion[];
  fingerprint: string;
  now?: Date;
}): { accept: boolean; supersedeIds: string[] } {
  const now = input.now ?? new Date();
  const matches = input.existing.filter((row) => row.fingerprint === input.fingerprint);
  const active = matches.filter((row) =>
    row.status === "suggested" || row.status === "editing" || row.status === "ready_to_copy",
  );
  if (active.length > 0) {
    return { accept: false, supersedeIds: [] };
  }
  const dismissed = matches
    .filter((row) => row.status === "dismissed")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (dismissed) {
    const age = now.getTime() - Date.parse(dismissed.updatedAt);
    if (!Number.isNaN(age) && age < DRAFT_TRIGGER_COOLDOWN_MS) {
      return { accept: false, supersedeIds: [] };
    }
  }
  const copied = matches.filter((row) => row.status === "copied");
  return { accept: true, supersedeIds: copied.map((row) => row.id) };
}
