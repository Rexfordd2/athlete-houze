import type { AthleteDataVisibility, StakeholderRole } from "@/db/schema/athlete-graph";
import {
  ROLE_READ_CEILINGS,
  ROLE_WRITE_CEILINGS,
  TRAINER_DEFAULT_DOMAINS,
  type SupportPrincipal,
  type SupportStakeholderLink,
} from "./types";

export function defaultReadScopes(role: StakeholderRole): AthleteDataVisibility[] {
  return [...ROLE_READ_CEILINGS[role]];
}

export function defaultWriteScopes(role: StakeholderRole): AthleteDataVisibility[] {
  return [...ROLE_WRITE_CEILINGS[role]];
}

export function intersectScopes(
  requested: readonly AthleteDataVisibility[],
  ceiling: readonly AthleteDataVisibility[],
): AthleteDataVisibility[] {
  return requested.filter((scope) => ceiling.includes(scope));
}

export function assertSameAthleteAccess(
  principalAthleteId: string,
  resourceAthleteId: string,
): void {
  if (principalAthleteId !== resourceAthleteId) {
    throw new Error("Cross-athlete access denied");
  }
}

export function isActiveLink(link: SupportStakeholderLink): boolean {
  return link.status === "active";
}

export function canPrincipalReadVisibility(
  principal: SupportPrincipal,
  link: SupportStakeholderLink | null,
  visibility: AthleteDataVisibility,
): boolean {
  if (principal.kind === "athlete") {
    return visibility !== "operator_only";
  }
  if (!link || !isActiveLink(link)) return false;
  if (principal.linkId !== link.id) return false;
  return link.canReadScopes.includes(visibility);
}

export function canPrincipalWriteVisibility(
  principal: SupportPrincipal,
  link: SupportStakeholderLink | null,
  visibility: AthleteDataVisibility,
): boolean {
  if (principal.kind === "athlete") {
    return visibility !== "operator_only" && visibility !== "share_safe_passport";
  }
  if (!link || !isActiveLink(link)) return false;
  if (principal.linkId !== link.id) return false;
  return link.canWriteScopes.includes(visibility);
}

/** Parents cannot author athlete outreach drafts. */
export function canAuthorOutreachDraft(principal: SupportPrincipal): boolean {
  return principal.kind === "athlete";
}

/** Coaches must not see family/academic/private recovery fields. */
export function coachForbiddenVisibilities(): readonly AthleteDataVisibility[] {
  return ["athlete_private", "athlete_and_guardian", "operator_only"];
}

export function effectiveReadScopesForLink(
  link: SupportStakeholderLink,
): AthleteDataVisibility[] {
  return intersectScopes(link.canReadScopes, ROLE_READ_CEILINGS[link.role]);
}

export function effectiveWriteScopesForLink(
  link: SupportStakeholderLink,
): AthleteDataVisibility[] {
  return intersectScopes(link.canWriteScopes, ROLE_WRITE_CEILINGS[link.role]);
}

export function seedLinkScopes(role: StakeholderRole): {
  canReadScopes: AthleteDataVisibility[];
  canWriteScopes: AthleteDataVisibility[];
  authorizedDomains: ReturnType<typeof defaultTrainerDomains>;
} {
  return {
    canReadScopes: defaultReadScopes(role),
    canWriteScopes: defaultWriteScopes(role),
    authorizedDomains: role === "trainer" ? defaultTrainerDomains() : [],
  };
}

export function defaultTrainerDomains() {
  return [...TRAINER_DEFAULT_DOMAINS];
}

export function assertLinkAllowsTrainerDomain(
  link: SupportStakeholderLink,
  domain: string,
): void {
  if (link.role !== "trainer") return;
  if (!link.authorizedDomains.includes(domain as never)) {
    throw new Error("Trainer domain not authorized");
  }
}
