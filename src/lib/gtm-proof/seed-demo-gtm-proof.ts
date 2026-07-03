import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { foundingAthletePackages, pilotCohorts } from "@/db/schema";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { DEMO_COHORT_KEY } from "@/lib/pilot-proof/types";
import { computeGtmProofMetrics } from "./compute-gtm-proof-metrics";
import { createGtmContact } from "./create-gtm-contact";
import { createPilotCommitment } from "./create-pilot-commitment";
import { createOutreachDraftIdempotent } from "./create-outreach-draft";
import { generateOutreachDrafts } from "./generate-outreach-drafts";
import { buildOutreachDraftKey } from "./normalize-contact-key";
import { recordCustomerDiscoveryInterview } from "./record-customer-discovery-interview";
import type { SeedDemoGtmProofResult } from "./types";
import { upsertPartnerPipelineRecord } from "./upsert-partner-pipeline-record";

const DEMO_INTERVIEW_DATE = "2026-06-15";

export async function seedDemoGtmProof(
  db: DbClient,
): Promise<SeedDemoGtmProofResult> {
  assertDemoMutationAllowed();

  const contactIds: string[] = [];
  let anyCreated = false;

  const parentContacts: Array<{
    displayName: string;
    email?: string;
    phone?: string;
    organizationName?: string;
    status: "interested" | "qualified" | "contacted";
  }> = [
    { displayName: "Maria Thompson", email: "maria.thompson@example.com", status: "interested" },
    { displayName: "David Chen", email: "david.chen@example.com", status: "qualified" },
    { displayName: "Lisa Rodriguez", phone: "714-555-0101", status: "contacted" },
  ];

  for (const p of parentContacts) {
    const result = await createGtmContact(db, {
      contactType: "parent",
      displayName: p.displayName,
      email: p.email,
      phone: p.phone,
      organizationName: p.organizationName,
      status: p.status,
      source: "demo-seed",
      relationshipStrength: "warm",
    });
    contactIds.push(result.contactId);
    if (result.created) anyCreated = true;
  }

  const athleteContacts = [
    { displayName: "Tyler Brooks", email: "tyler.brooks@example.com", status: "interested" as const },
    { displayName: "Aisha Patel", email: "aisha.patel@example.com", status: "new" as const },
  ];

  for (const a of athleteContacts) {
    const result = await createGtmContact(db, {
      contactType: "athlete",
      displayName: a.displayName,
      email: a.email,
      status: a.status,
      source: "demo-seed",
    });
    contactIds.push(result.contactId);
    if (result.created) anyCreated = true;
  }

  const coachContacts = [
    { displayName: "Coach Williams", organizationName: "OC Elite 7v7", email: "coach.williams@example.com" },
    { displayName: "Coach Nakamura", organizationName: "South Bay Training", email: "coach.nakamura@example.com" },
  ];

  for (const c of coachContacts) {
    const result = await createGtmContact(db, {
      contactType: "coach",
      displayName: c.displayName,
      organizationName: c.organizationName,
      email: c.email,
      status: "interested",
      source: "demo-seed",
      relationshipStrength: "trusted",
    });
    contactIds.push(result.contactId);
    if (result.created) anyCreated = true;
  }

  const sponsorContacts = [
    { displayName: "James Ortiz", organizationName: "Local Auto Group", email: "j.ortiz@localauto.example.com" },
    { displayName: "Sarah Kim", organizationName: "FitFuel Nutrition", email: "s.kim@fitfuel.example.com" },
  ];

  for (const s of sponsorContacts) {
    const result = await createGtmContact(db, {
      contactType: "sponsor",
      displayName: s.displayName,
      organizationName: s.organizationName,
      email: s.email,
      status: "contacted",
      source: "demo-seed",
    });
    contactIds.push(result.contactId);
    if (result.created) anyCreated = true;
  }

  const schoolAdmin = await createGtmContact(db, {
    contactType: "school_admin",
    displayName: "Principal Davis",
    organizationName: "Mission Viejo High School",
    email: "pdavis@mvhs.example.com",
    status: "interested",
    source: "demo-seed",
  });
  contactIds.push(schoolAdmin.contactId);
  if (schoolAdmin.created) anyCreated = true;

  const advisor = await createGtmContact(db, {
    contactType: "advisor",
    displayName: "Dr. Elena Vasquez",
    organizationName: "Youth Sports Advisory",
    email: "e.vasquez@ysa.example.com",
    status: "qualified",
    source: "demo-seed",
    relationshipStrength: "champion",
  });
  contactIds.push(advisor.contactId);
  if (advisor.created) anyCreated = true;

  const interviewIds: string[] = [];
  const interviewSpecs = [
    { contactId: contactIds[0], segment: "parent" as const, painScore: 4, willingnessToPayScore: 3, summary: "Wants verified proof for recruiting, skeptical of hype" },
    { contactId: contactIds[1], segment: "parent" as const, painScore: 5, willingnessToPayScore: 4, summary: "Ready to invest if passport is share-safe" },
    { contactId: contactIds[3], segment: "athlete" as const, painScore: 3, willingnessToPayScore: 2, summary: "Needs help with content and momentum tracking" },
    { contactId: contactIds[5], segment: "coach" as const, painScore: 4, urgencyScore: 4, summary: "Interested in pilot for 5 athletes" },
    { contactId: contactIds[7], segment: "sponsor" as const, painScore: 3, trustScore: 4, summary: "Wants brand-safe athlete profiles, no outcome guarantees" },
  ];

  for (const spec of interviewSpecs) {
    const result = await recordCustomerDiscoveryInterview(db, {
      contactId: spec.contactId,
      segment: spec.segment,
      interviewDate: DEMO_INTERVIEW_DATE,
      status: "completed",
      painScore: spec.painScore,
      willingnessToPayScore: spec.willingnessToPayScore,
      urgencyScore: spec.urgencyScore,
      trustScore: spec.trustScore,
      summary: spec.summary,
      keyPains: ["visibility", "proof tracking"],
      followUpNeeded: false,
    });
    interviewIds.push(result.interviewId);
    if (result.created) anyCreated = true;
  }

  const schoolPartner = await upsertPartnerPipelineRecord(db, {
    partnerType: "school",
    name: "Mission Viejo High School",
    primaryContactId: schoolAdmin.contactId,
    stage: "discovery_completed",
    priority: "high",
    estimatedValueCents: 1500000,
    probability: 40,
    nextStep: "Schedule pilot proposal review",
  });

  const clubPartner = await upsertPartnerPipelineRecord(db, {
    partnerType: "club",
    name: "OC Elite 7v7",
    primaryContactId: contactIds[5],
    stage: "meeting_scheduled",
    priority: "medium",
    estimatedValueCents: 500000,
    probability: 30,
    nextStep: "Coach discovery follow-up",
  });

  const sponsorPartner = await upsertPartnerPipelineRecord(db, {
    partnerType: "sponsor",
    name: "Local Auto Group",
    primaryContactId: contactIds[7],
    stage: "contacted",
    priority: "medium",
    estimatedValueCents: 250000,
    probability: 20,
    nextStep: "Send brand-safe athlete profile sample",
  });

  const partnerIds = [
    schoolPartner.partnerId,
    clubPartner.partnerId,
    sponsorPartner.partnerId,
  ];
  if (schoolPartner.created || clubPartner.created || sponsorPartner.created) {
    anyCreated = true;
  }

  const [cohort] = await db
    .select()
    .from(pilotCohorts)
    .where(eq(pilotCohorts.cohortKey, DEMO_COHORT_KEY))
    .limit(1);

  const [demoPackage] = await db
    .select()
    .from(foundingAthletePackages)
    .where(eq(foundingAthletePackages.athleteId, DEMO_ATHLETE_ID))
    .limit(1);

  const commitmentIds: string[] = [];

  if (demoPackage) {
    const foundingCommitment = await createPilotCommitment(db, {
      commitmentType: "founding_athlete_reservation",
      contactId: contactIds[0],
      cohortId: cohort?.id ?? null,
      athleteId: DEMO_ATHLETE_ID,
      packageId: demoPackage.id,
      status: "verbal",
      amountCents: demoPackage.priceCents,
      isRevenueConfirmed: false,
      evidenceType: "note",
      evidenceSummary: "Verbal interest from parent contact — not confirmed revenue",
    });
    commitmentIds.push(foundingCommitment.commitmentId);
    if (foundingCommitment.created) anyCreated = true;
  }

  const sponsorCommitment = await createPilotCommitment(db, {
    commitmentType: "sponsor_interest",
    contactId: contactIds[7],
    partnerId: sponsorPartner.partnerId,
    status: "verbal",
    amountCents: 250000,
    isRevenueConfirmed: false,
    evidenceType: "note",
    evidenceSummary: "Sponsor expressed interest in local athlete campaign pilot",
  });
  commitmentIds.push(sponsorCommitment.commitmentId);
  if (sponsorCommitment.created) anyCreated = true;

  const draftIds: string[] = [];
  const draftSpecs = [
    {
      contactId: contactIds[0],
      audience: "parent" as const,
      draftType: "intro" as const,
      channel: "email_stub" as const,
      title: "Founding Athlete Passport Invite",
      body: "Hi Maria — we're launching a founding athlete cohort focused on verified momentum proof. Would you be open to a brief conversation?",
    },
    {
      contactId: contactIds[5],
      audience: "coach" as const,
      draftType: "pilot_invite" as const,
      channel: "email_stub" as const,
      title: "Coach Pilot Intro",
      body: "Coach Williams — we're piloting momentum proof tools for athletes. No recruiting guarantees. Interested in a pilot conversation?",
    },
    {
      partnerId: schoolPartner.partnerId,
      audience: "school" as const,
      draftType: "pilot_invite" as const,
      channel: "call_script" as const,
      title: "School Pilot Request",
      body: "Request pilot conversation with Mission Viejo High School athletics program.",
    },
  ];

  for (const spec of draftSpecs) {
    const draftKey = buildOutreachDraftKey({
      audience: spec.audience,
      draftType: spec.draftType,
      contactId: spec.contactId,
      partnerId: spec.partnerId,
    });
    const result = await createOutreachDraftIdempotent(db, {
      ...spec,
      draftKey,
    });
    draftIds.push(result.draftId);
    if (result.created) anyCreated = true;
  }

  const generateResult = await generateOutreachDrafts(db, {
    targetType: "all",
  });
  for (const d of generateResult.drafts) {
    if (!draftIds.includes(d.draftId)) {
      draftIds.push(d.draftId);
    }
  }
  if (generateResult.created > 0) anyCreated = true;

  const metrics = await computeGtmProofMetrics(db, {
    cohortId: cohort?.id ?? null,
  });
  if (metrics.created) anyCreated = true;

  return {
    contactIds,
    interviewIds,
    partnerIds,
    commitmentIds,
    draftIds,
    metricsId: metrics.metricsId,
    created: anyCreated,
  };
}
