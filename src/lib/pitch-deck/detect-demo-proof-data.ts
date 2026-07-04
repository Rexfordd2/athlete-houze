import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { getDeploymentRuntimeConfig } from "@/lib/deployment/deployment-env";
import type { getGtmProofDashboard } from "@/lib/gtm-proof/get-gtm-proof-dashboard";
import type {
  PilotCommitmentStatus,
  SafePartnerPipelineRecord,
  SafePilotCommitment,
} from "@/lib/gtm-proof/types";
import { DEMO_COHORT_KEY } from "@/lib/pilot-proof/types";
import type { getPilotProofDashboard } from "@/lib/pilot-proof/get-pilot-proof-dashboard";

/** Display names from `seedDemoGtmProof` — used to detect synthetic walkthrough contacts. */
export const KNOWN_DEMO_GTM_CONTACT_NAMES = new Set([
  "Maria Thompson",
  "David Chen",
  "Lisa Rodriguez",
  "Tyler Brooks",
  "Aisha Patel",
  "Coach Williams",
  "Coach Nakamura",
  "James Ortiz",
  "Sarah Kim",
  "Principal Davis",
  "Dr. Elena Vasquez",
]);

export type PilotProofDashboardData = Awaited<
  ReturnType<typeof getPilotProofDashboard>
>;
export type GtmProofDashboardData = Awaited<
  ReturnType<typeof getGtmProofDashboard>
>;

export function isDemoRuntimeContext(): boolean {
  return getDeploymentRuntimeConfig().demoMode;
}

export function containsDemoMarker(text: string | null | undefined): boolean {
  return Boolean(text && /\bdemo\b/i.test(text));
}

export function isKnownDemoGtmContact(displayName: string): boolean {
  return KNOWN_DEMO_GTM_CONTACT_NAMES.has(displayName.trim());
}

export function isDemoGtmContact(contact: {
  source: string | null;
  displayName: string;
}): boolean {
  return contact.source === "demo-seed" || isKnownDemoGtmContact(contact.displayName);
}

export function isDemoPilotProofData(pilot: PilotProofDashboardData): boolean {
  const cohort = pilot.cohort;
  if (!cohort) return false;

  if (cohort.cohortKey === DEMO_COHORT_KEY) return true;
  if (containsDemoMarker(cohort.name) || containsDemoMarker(cohort.description)) {
    return true;
  }

  if (pilot.registrations.length > 0) {
    const allDemoSeed = pilot.registrations.every((r) => r.source === "demo-seed");
    if (allDemoSeed) return true;
  }

  if (pilot.foundingPackages.length > 0) {
    const allDemoAthlete = pilot.foundingPackages.every(
      (p) => p.athleteId === DEMO_ATHLETE_ID,
    );
    if (allDemoAthlete) return true;
  }

  if (
    isDemoRuntimeContext() &&
    pilot.registrations.some((r) => r.source === "demo-seed")
  ) {
    return true;
  }

  return false;
}

export function isDemoGtmProofData(gtm: GtmProofDashboardData): boolean {
  const contacts = gtm.contacts ?? [];
  if (contacts.length === 0) {
    return false;
  }

  const demoContacts = contacts.filter(isDemoGtmContact);
  if (demoContacts.length === contacts.length) {
    return true;
  }

  if (demoContacts.length >= 3 && demoContacts.length / contacts.length >= 0.75) {
    return true;
  }

  if (isDemoRuntimeContext() && demoContacts.length > 0) {
    return true;
  }

  return false;
}

export function getDemoGtmContactIds(gtm: GtmProofDashboardData): Set<string> {
  return new Set(
    (gtm.contacts ?? []).filter(isDemoGtmContact).map((contact) => contact.id),
  );
}

const INACTIVE_COMMITMENT_STATUSES = new Set<PilotCommitmentStatus>([
  "cancelled",
  "archived",
]);

const INACTIVE_PARTNER_STAGES = new Set([
  "declined",
  "archived",
]);

export interface GtmFinancialEvidenceCounts {
  foundingReservationsCount: number;
  confirmedRevenueCents: number;
  pipelineValueCents: number;
}

export interface SourceAwareGtmFinancialEvidence {
  real: GtmFinancialEvidenceCounts;
  demo: GtmFinancialEvidenceCounts;
  unattributed: GtmFinancialEvidenceCounts;
}

function isActiveCommitment(commitment: SafePilotCommitment): boolean {
  return !INACTIVE_COMMITMENT_STATUSES.has(commitment.status);
}

function isFoundingReservation(commitment: SafePilotCommitment): boolean {
  return (
    commitment.commitmentType === "founding_athlete_reservation" &&
    isActiveCommitment(commitment)
  );
}

function findGtmContact(
  gtm: GtmProofDashboardData,
  contactId: string | null | undefined,
) {
  if (!contactId) return undefined;
  return (gtm.contacts ?? []).find((contact) => contact.id === contactId);
}

export function isDemoPartnerPipelineRecord(
  partner: SafePartnerPipelineRecord,
  demoContactIds: Set<string>,
): boolean {
  if (
    partner.primaryContactId &&
    demoContactIds.has(partner.primaryContactId)
  ) {
    return true;
  }

  if (containsDemoMarker(partner.name) || containsDemoMarker(partner.nextStep)) {
    return true;
  }

  return false;
}

export function isDemoPilotCommitment(
  commitment: SafePilotCommitment,
  gtm: GtmProofDashboardData,
  demoContactIds: Set<string> = getDemoGtmContactIds(gtm),
): boolean {
  if (commitment.contactId && demoContactIds.has(commitment.contactId)) {
    return true;
  }

  if (commitment.athleteId === DEMO_ATHLETE_ID) {
    return true;
  }

  const relatedContact = findGtmContact(gtm, commitment.contactId);
  if (relatedContact && isDemoGtmContact(relatedContact)) {
    return true;
  }

  if (commitment.partnerId) {
    const partner = (gtm.partnerPipeline ?? []).find(
      (record) => record.id === commitment.partnerId,
    );
    if (partner && isDemoPartnerPipelineRecord(partner, demoContactIds)) {
      return true;
    }
  }

  if (
    containsDemoMarker(commitment.evidenceSummary) ||
    containsDemoMarker(commitment.commitmentKey)
  ) {
    return true;
  }

  return false;
}

export function splitPilotCommitments(
  gtm: GtmProofDashboardData,
  demoContactIds: Set<string> = getDemoGtmContactIds(gtm),
): { demo: SafePilotCommitment[]; real: SafePilotCommitment[] } {
  const demo: SafePilotCommitment[] = [];
  const real: SafePilotCommitment[] = [];

  for (const commitment of gtm.pilotCommitments ?? []) {
    if (isDemoPilotCommitment(commitment, gtm, demoContactIds)) {
      demo.push(commitment);
    } else {
      real.push(commitment);
    }
  }

  return { demo, real };
}

function splitPartnerPipeline(
  gtm: GtmProofDashboardData,
  demoContactIds: Set<string>,
): {
  demo: SafePartnerPipelineRecord[];
  real: SafePartnerPipelineRecord[];
} {
  const demo: SafePartnerPipelineRecord[] = [];
  const real: SafePartnerPipelineRecord[] = [];

  for (const partner of gtm.partnerPipeline ?? []) {
    if (isDemoPartnerPipelineRecord(partner, demoContactIds)) {
      demo.push(partner);
    } else {
      real.push(partner);
    }
  }

  return { demo, real };
}

function sumConfirmedRevenueCents(commitments: SafePilotCommitment[]): number {
  return commitments.reduce((sum, commitment) => {
    if (commitment.isRevenueConfirmed && commitment.amountCents) {
      return sum + commitment.amountCents;
    }
    return sum;
  }, 0);
}

function sumPipelineValueCents(
  commitments: SafePilotCommitment[],
  partners: SafePartnerPipelineRecord[],
): number {
  const partnerPipelineValue = partners.reduce((sum, partner) => {
    if (
      partner.estimatedValueCents &&
      !INACTIVE_PARTNER_STAGES.has(partner.stage)
    ) {
      const probability = partner.probability ?? 100;
      return (
        sum + Math.round((partner.estimatedValueCents * probability) / 100)
      );
    }
    return sum;
  }, 0);

  const unconfirmedCommitmentValue = commitments.reduce((sum, commitment) => {
    if (
      !commitment.isRevenueConfirmed &&
      commitment.amountCents &&
      isActiveCommitment(commitment)
    ) {
      return sum + commitment.amountCents;
    }
    return sum;
  }, 0);

  return partnerPipelineValue + unconfirmedCommitmentValue;
}

function countFinancialEvidence(
  commitments: SafePilotCommitment[],
  partners: SafePartnerPipelineRecord[],
): GtmFinancialEvidenceCounts {
  return {
    foundingReservationsCount: commitments.filter(isFoundingReservation).length,
    confirmedRevenueCents: sumConfirmedRevenueCents(commitments),
    pipelineValueCents: sumPipelineValueCents(commitments, partners),
  };
}

function subtractCounts(
  aggregate: GtmFinancialEvidenceCounts,
  ...parts: GtmFinancialEvidenceCounts[]
): GtmFinancialEvidenceCounts {
  const attributed = parts.reduce(
    (sum, part) => ({
      foundingReservationsCount:
        sum.foundingReservationsCount + part.foundingReservationsCount,
      confirmedRevenueCents: sum.confirmedRevenueCents + part.confirmedRevenueCents,
      pipelineValueCents: sum.pipelineValueCents + part.pipelineValueCents,
    }),
    {
      foundingReservationsCount: 0,
      confirmedRevenueCents: 0,
      pipelineValueCents: 0,
    },
  );

  return {
    foundingReservationsCount: Math.max(
      0,
      aggregate.foundingReservationsCount - attributed.foundingReservationsCount,
    ),
    confirmedRevenueCents: Math.max(
      0,
      aggregate.confirmedRevenueCents - attributed.confirmedRevenueCents,
    ),
    pipelineValueCents: Math.max(
      0,
      aggregate.pipelineValueCents - attributed.pipelineValueCents,
    ),
  };
}

export function computeSourceAwareGtmFinancialEvidence(
  gtm: GtmProofDashboardData,
  demoContactIds: Set<string> = getDemoGtmContactIds(gtm),
): SourceAwareGtmFinancialEvidence {
  const { demo: demoCommitments, real: realCommitments } = splitPilotCommitments(
    gtm,
    demoContactIds,
  );
  const { demo: demoPartners, real: realPartners } = splitPartnerPipeline(
    gtm,
    demoContactIds,
  );

  const real = countFinancialEvidence(realCommitments, realPartners);
  const demo = countFinancialEvidence(demoCommitments, demoPartners);

  const aggregate: GtmFinancialEvidenceCounts = {
    foundingReservationsCount:
      gtm.latestMetrics?.foundingReservationsCount ?? 0,
    confirmedRevenueCents: gtm.latestMetrics?.confirmedRevenueCents ?? 0,
    pipelineValueCents: gtm.latestMetrics?.pipelineValueCents ?? 0,
  };

  const unattributed = subtractCounts(aggregate, real, demo);

  return { real, demo, unattributed };
}
