import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { gtmContacts, partnerPipelineRecords } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { createOutreachDraftIdempotent } from "./create-outreach-draft";
import { buildOutreachDraftKey } from "./normalize-contact-key";
import type { OutreachAudience, OutreachChannel, OutreachDraftResult, OutreachDraftType } from "./types";

export interface GenerateOutreachDraftsInput {
  targetType: "contact" | "partner" | "all";
  targetId?: string;
}

const DRAFT_TEMPLATES: Array<{
  audience: OutreachAudience;
  draftType: OutreachDraftType;
  channel: OutreachChannel;
  title: string;
  body: string;
}> = [
  {
    audience: "parent",
    draftType: "intro",
    channel: "email_stub",
    title: "Founding Athlete Passport — Parent Invite",
    body: "Hi — we're launching a founding athlete cohort focused on verified momentum proof, not hype. The passport packages assessment, passport, and share-safe opportunity profile. Would you be open to a 15-minute conversation about whether this fits your athlete's goals?",
  },
  {
    audience: "coach",
    draftType: "pilot_invite",
    channel: "email_stub",
    title: "Coach Pilot Intro — Athlete Houze",
    body: "Coach — we're piloting a small cohort to help athletes build verified momentum profiles coaches and sponsors can trust. No recruiting guarantees — just structured proof. Interested in a brief pilot conversation?",
  },
  {
    audience: "school",
    draftType: "pilot_invite",
    channel: "call_script",
    title: "School Pilot Conversation Request",
    body: "Opening: We're building athlete momentum proof tools for modern athletes. Ask: Would your program be open to a small pilot with 3-5 athletes? Close: Schedule discovery call, no commitments required.",
  },
  {
    audience: "sponsor",
    draftType: "sponsor_pitch",
    channel: "email_stub",
    title: "Local Athlete Campaign Intro",
    body: "We're connecting local sponsors with verified athlete momentum profiles — brand-safe, compliance-reviewed, no outcome guarantees. Would you be open to reviewing a pilot athlete profile?",
  },
  {
    audience: "investor",
    draftType: "update",
    channel: "email_stub",
    title: "GTM Proof Update — Athlete Houze",
    body: "Quick proof update: customer discovery interviews completed, founding athlete reservations tracked, pilot commitments logged manually. Confirmed revenue only where evidenced. Happy to share dashboard snapshot.",
  },
];

export async function generateOutreachDrafts(
  db: DbClient,
  input: GenerateOutreachDraftsInput,
): Promise<{ drafts: OutreachDraftResult[]; created: number }> {
  assertDemoMutationAllowed();

  const results: OutreachDraftResult[] = [];
  let created = 0;

  if (input.targetType === "contact" && input.targetId) {
    const [contact] = await db
      .select()
      .from(gtmContacts)
      .where(eq(gtmContacts.id, input.targetId))
      .limit(1);

    if (!contact) {
      return { drafts: [], created: 0 };
    }

    const audienceMap: Record<string, OutreachAudience> = {
      parent: "parent",
      athlete: "athlete",
      coach: "coach",
      school_admin: "school",
      club_operator: "club",
      facility_owner: "facility",
      sponsor: "sponsor",
      advisor: "advisor",
      investor: "investor",
    };

    const audience = audienceMap[contact.contactType] ?? "athlete";
    const template =
      DRAFT_TEMPLATES.find((t) => t.audience === audience) ?? DRAFT_TEMPLATES[0];

    const draftKey = buildOutreachDraftKey({
      audience: template.audience,
      draftType: template.draftType,
      contactId: contact.id,
    });

    const result = await createOutreachDraftIdempotent(db, {
      contactId: contact.id,
      audience: template.audience,
      draftType: template.draftType,
      channel: template.channel,
      title: template.title,
      body: template.body.replace("Hi —", `Hi ${contact.displayName} —`),
      draftKey,
    });

    results.push(result);
    if (result.created) created++;
    return { drafts: results, created };
  }

  if (input.targetType === "partner" && input.targetId) {
    const [partner] = await db
      .select()
      .from(partnerPipelineRecords)
      .where(eq(partnerPipelineRecords.id, input.targetId))
      .limit(1);

    if (!partner) {
      return { drafts: [], created: 0 };
    }

    const audienceMap: Record<string, OutreachAudience> = {
      school: "school",
      club: "club",
      facility: "facility",
      sponsor: "sponsor",
      advisor: "advisor",
      investor: "investor",
    };

    const audience = audienceMap[partner.partnerType] ?? "school";
    const template =
      DRAFT_TEMPLATES.find((t) => t.audience === audience) ?? DRAFT_TEMPLATES[2];

    const draftKey = buildOutreachDraftKey({
      audience: template.audience,
      draftType: template.draftType,
      partnerId: partner.id,
    });

    const result = await createOutreachDraftIdempotent(db, {
      partnerId: partner.id,
      contactId: partner.primaryContactId,
      audience: template.audience,
      draftType: template.draftType,
      channel: template.channel,
      title: template.title,
      body: template.body.replace("your program", partner.name),
      draftKey,
    });

    results.push(result);
    if (result.created) created++;
    return { drafts: results, created };
  }

  for (const template of DRAFT_TEMPLATES) {
    const draftKey = buildOutreachDraftKey({
      audience: template.audience,
      draftType: template.draftType,
    });

    const result = await createOutreachDraftIdempotent(db, {
      audience: template.audience,
      draftType: template.draftType,
      channel: template.channel,
      title: template.title,
      body: template.body,
      draftKey,
    });

    results.push(result);
    if (result.created) created++;
  }

  return { drafts: results, created };
}
