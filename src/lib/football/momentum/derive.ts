export const RECRUITING_MOMENTUM_EVENT_TYPES = [
  "athlete_contacted",
  "staff_acknowledged",
  "staff_replied",
  "film_requested",
  "transcript_requested",
  "questionnaire_requested",
  "camp_invite",
  "visit_invite",
  "phone_call",
  "position_coach_contact",
  "head_coach_contact",
  "offer_reported",
  "offer_verified",
  "athlete_followup",
  "no_response",
] as const;

export type RecruitingMomentumEventType = (typeof RECRUITING_MOMENTUM_EVENT_TYPES)[number];

export type RecruitingMomentumEvent = {
  athleteId: string | null;
  sessionId: string | null;
  organizationId: string;
  organizationName: string;
  eventType: RecruitingMomentumEventType;
  occurredAt: string;
  detail: string;
  sourceTitle: string | null;
  sourceUrl: string | null;
  verified: boolean;
};

export type RecruitingMomentumResult = {
  level: 0 | 1 | 2 | 3 | 4 | 5;
  explanation: string;
  eventsUsed: RecruitingMomentumEventType[];
};

const EVENT_LEVEL: Record<RecruitingMomentumEventType, 0 | 1 | 2 | 3 | 4 | 5> = {
  no_response: 0,
  athlete_contacted: 1,
  athlete_followup: 1,
  staff_acknowledged: 2,
  staff_replied: 2,
  film_requested: 3,
  transcript_requested: 3,
  questionnaire_requested: 3,
  camp_invite: 4,
  visit_invite: 4,
  phone_call: 4,
  position_coach_contact: 4,
  head_coach_contact: 4,
  offer_reported: 4,
  offer_verified: 5,
};

const LEVEL_COPY: Record<0 | 1 | 2 | 3 | 4 | 5, string> = {
  0: "No verified interaction is stored.",
  1: "The athlete initiated contact. That is not coach interest.",
  2: "Staff acknowledgment or a response is stored. That is not an evaluation of desire.",
  3: "Staff requested film, information, or a transcript.",
  4: "Repeated communication, a camp invite, or a visit invite is stored.",
  5: "A verified concrete recruiting action is stored.",
};

export function deriveRecruitingMomentum(
  events: RecruitingMomentumEvent[],
): RecruitingMomentumResult {
  const usable = events.filter((event) => event.eventType !== "no_response");
  let level: 0 | 1 | 2 | 3 | 4 | 5 = 0;
  for (const event of usable) {
    const next = EVENT_LEVEL[event.eventType];
    if (event.eventType === "offer_verified" && !event.verified) continue;
    if (next > level) level = next;
  }
  const staffEvents = usable.filter((event) =>
    ["staff_acknowledged", "staff_replied", "position_coach_contact", "head_coach_contact", "phone_call"].includes(
      event.eventType,
    ),
  );
  if (level < 4 && staffEvents.length >= 2) level = 4;

  return {
    level,
    explanation: LEVEL_COPY[level],
    eventsUsed: [...new Set(usable.map((event) => event.eventType))],
  };
}
