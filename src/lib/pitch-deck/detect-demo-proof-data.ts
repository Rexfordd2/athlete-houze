import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { getDeploymentRuntimeConfig } from "@/lib/deployment/deployment-env";
import type { getGtmProofDashboard } from "@/lib/gtm-proof/get-gtm-proof-dashboard";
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
