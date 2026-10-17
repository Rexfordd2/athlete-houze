import "server-only";

import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { AuthenticationRequiredError, AuthRuntimeError } from "./identity";
import {
  AccountDisabledError,
  InternalUserProvisioningError,
  OwnershipAuthorizationError,
  getOrCreateAuthenticatedUser,
} from "./internal-user";
import { P3SyntheticWriteAccessDeniedError } from "@/lib/deployment/p3-synthetic-write-guard";
import {
  canReadAthleteResource,
  type AthleteAccessContext,
} from "./athlete-authorization";
import {
  RELATIONSHIP_PERMISSION_CEILINGS,
  intersectScopes,
} from "./permission-scopes";
import {
  acknowledgementsMatchCurrentPolicies,
  isCanonicalProfileComplete,
  type CanonicalSetupPrefill,
  type PrimarySport,
  type RelationshipIntent,
  type SetupClassification,
} from "./canonical-setup-schema";
import { getOwnershipStore } from "./ownership-store";
import type {
  AthleteRecord,
  InternalUserRecord,
  OwnershipStore,
} from "./ownership-types";
import { readLegalDocumentsStatus } from "@/lib/privacy/legal-documents";
import { isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import { readOrCreateCorrelationId } from "@/lib/http/correlation-id";
import type { AthleteUserRelationshipRow } from "@/db/schema";

export const ATHLETE_CONTEXT_STATUSES = [
  "SIGNED_OUT",
  "NO_ATHLETE_LINK",
  "PROFILE_INCOMPLETE",
  "CONSENT_UPDATE_REQUIRED",
  "READY",
  "SERVER_ERROR",
  "FORBIDDEN",
] as const;

export type AthleteContextStatus = (typeof ATHLETE_CONTEXT_STATUSES)[number];

export type AthleteContextRole = "athlete_self" | "guardian" | "member";

export type AthleteContextReasonCode =
  | "signed_out"
  | "no_athlete_link"
  | "profile_incomplete"
  | "consent_update_required"
  | "ready"
  | "db_unavailable"
  | "schema_not_ready"
  | "auth_forwarding_failed"
  | "auth_runtime_failed"
  | "user_provisioning_failed"
  | "parse_failed"
  | "network_failed"
  | "forbidden"
  | "unrelated_athlete";

export class AthleteGatewayError extends Error {
  readonly status = "SERVER_ERROR" as const;
  readonly reasonCode: AthleteContextReasonCode;
  readonly correlationId: string;

  constructor(reasonCode: AthleteContextReasonCode, correlationId: string) {
    super("This page could not load");
    this.name = "AthleteGatewayError";
    this.reasonCode = reasonCode;
    this.correlationId = correlationId;
  }
}

export type CanonicalAthleteProfileView = {
  classification: string;
  primarySport: string;
  positionCode: string | null;
  gradYear: number;
  homeState: string | null;
};

export type ActiveAthleteContext = {
  status: AthleteContextStatus;
  reasonCode: AthleteContextReasonCode;
  correlationId: string;
  authenticatedUserId: string | null;
  applicationUserId: string | null;
  activeAthleteId: string | null;
  role: AthleteContextRole | null;
  authorized: boolean;
  setupStatus: "missing" | "incomplete" | "complete" | "unknown";
  consentStatus: "current" | "stale" | "unknown";
  profile: CanonicalAthleteProfileView | null;
  prefill: CanonicalSetupPrefill | null;
  user: InternalUserRecord | null;
  relationship: AthleteUserRelationshipRow | null;
  athlete: AthleteRecord | null;
};

function emptyContext(
  status: AthleteContextStatus,
  reasonCode: AthleteContextReasonCode,
  correlationId: string,
  patch: Partial<ActiveAthleteContext> = {},
): ActiveAthleteContext {
  return {
    status,
    reasonCode,
    correlationId,
    authenticatedUserId: null,
    applicationUserId: null,
    activeAthleteId: null,
    role: null,
    authorized: false,
    setupStatus: "unknown",
    consentStatus: "unknown",
    profile: null,
    prefill: null,
    user: null,
    relationship: null,
    athlete: null,
    ...patch,
  };
}

function roleFor(
  relationship: AthleteUserRelationshipRow,
): AthleteContextRole {
  if (relationship.relationshipType === "athlete_self") return "athlete_self";
  if (relationship.relationshipType === "guardian") return "guardian";
  return "member";
}

function asPrefill(
  athlete: AthleteRecord,
  relationship: AthleteUserRelationshipRow,
  fallbackName: string,
): CanonicalSetupPrefill {
  const classification: SetupClassification =
    athlete.classification === "high_school" ? "high_school" : "adult";
  const primarySport: PrimarySport =
    athlete.primarySport === "other" ? "other" : "football";
  const relationshipIntent: RelationshipIntent =
    relationship.relationshipType === "guardian"
      ? "parent_or_guardian"
      : "athlete_self";
  return {
    displayName: athlete.displayName || fallbackName || "Athlete",
    relationshipIntent,
    classification,
    primarySport,
    position: athlete.positionCode,
    gradYear: athlete.gradYear,
    state: athlete.homeState,
  };
}

function reasonFromUnknown(err: unknown): AthleteContextReasonCode {
  if (isSchemaNotReadyError(err)) return "schema_not_ready";
  if (err instanceof AuthRuntimeError) return "auth_runtime_failed";
  if (err instanceof InternalUserProvisioningError) {
    return "user_provisioning_failed";
  }
  const message = err instanceof Error ? err.message : String(err);
  if (/fetch|network|ECONN|ETIMEDOUT|timeout/i.test(message)) return "network_failed";
  if (/JSON|parse|syntax/i.test(message)) return "parse_failed";
  return "db_unavailable";
}

function logGateway(context: ActiveAthleteContext, stage?: string): void {
  console.info(
    "[athlete-context]",
    context.correlationId,
    context.status,
    context.reasonCode,
    stage ? `stage=${stage}` : "",
  );
}

function pickLinkedRelationship(
  existing: AthleteUserRelationshipRow[],
  activeAthleteId?: string | null,
): AthleteUserRelationshipRow | null {
  const usable = existing.filter((row) => row.athleteId !== DEMO_ATHLETE_ID);
  if (activeAthleteId && activeAthleteId !== DEMO_ATHLETE_ID) {
    const active = usable.find((row) => row.athleteId === activeAthleteId);
    if (active) return active;
  }
  return (
    usable.find((row) => row.relationshipType === "athlete_self") ??
    usable.find((row) => row.relationshipType === "guardian") ??
    usable[0] ??
    null
  );
}

export type ResolveActiveAthleteContextInput = {
  store?: OwnershipStore;
  resource?: string;
  requestedAthleteId?: string | null;
  correlationId?: string;
  headers?: Headers | { get(name: string): string | null };
};

/**
 * Server-authoritative active-athlete gateway.
 * Reuses Clerk identity + ownership store + policy acknowledgements.
 * Never treats a transport/parse/auth-forwarding failure as a missing profile.
 */
export async function resolveActiveAthleteContext(
  input: ResolveActiveAthleteContextInput = {},
): Promise<ActiveAthleteContext> {
  const correlationId =
    input.correlationId ?? readOrCreateCorrelationId(input.headers);
  const store = input.store ?? getOwnershipStore();
  const resource = input.resource ?? "journey";
  const requested = input.requestedAthleteId?.trim() || null;

  let user: InternalUserRecord;
  try {
    user = await getOrCreateAuthenticatedUser(store);
  } catch (err) {
    if (err instanceof AuthenticationRequiredError) {
      const ctx = emptyContext("SIGNED_OUT", "signed_out", correlationId);
      logGateway(ctx, "session_missing");
      return ctx;
    }
    if (err instanceof AuthRuntimeError) {
      const ctx = emptyContext(
        "SERVER_ERROR",
        "auth_runtime_failed",
        correlationId,
      );
      logGateway(ctx, "auth_runtime");
      return ctx;
    }
    if (err instanceof InternalUserProvisioningError) {
      const ctx = emptyContext(
        "SERVER_ERROR",
        "user_provisioning_failed",
        correlationId,
      );
      logGateway(ctx, `${err.stage}:${err.sqlState ?? "none"}`);
      return ctx;
    }
    if (err instanceof AccountDisabledError) {
      const ctx = emptyContext("FORBIDDEN", "forbidden", correlationId);
      logGateway(ctx);
      return ctx;
    }
    if (err instanceof P3SyntheticWriteAccessDeniedError) {
      const ctx = emptyContext("FORBIDDEN", "forbidden", correlationId);
      logGateway(ctx, "p3_write_guard");
      return ctx;
    }
    const ctx = emptyContext(
      "SERVER_ERROR",
      reasonFromUnknown(err),
      correlationId,
    );
    logGateway(ctx);
    return ctx;
  }

  const base = {
    authenticatedUserId: user.clerkSubject,
    applicationUserId: user.id,
    user,
  };

  let relationships: AthleteUserRelationshipRow[];
  try {
    relationships = await store.listActiveRelationshipsForUser(user.id);
  } catch (err) {
    const ctx = emptyContext("SERVER_ERROR", reasonFromUnknown(err), correlationId, base);
    logGateway(ctx);
    return ctx;
  }

  if (requested) {
    const match = relationships.find((row) => row.athleteId === requested);
    if (!match || requested === DEMO_ATHLETE_ID) {
      const ctx = emptyContext("FORBIDDEN", "unrelated_athlete", correlationId, {
        ...base,
      });
      logGateway(ctx);
      return ctx;
    }
  }

  const linked = requested
    ? relationships.find((row) => row.athleteId === requested) ?? null
    : pickLinkedRelationship(relationships, user.activeAthleteId);

  if (!linked) {
    const ctx = emptyContext("NO_ATHLETE_LINK", "no_athlete_link", correlationId, {
      ...base,
      setupStatus: "missing",
    });
    logGateway(ctx);
    return ctx;
  }

  if (!canReadAthleteResource(linked, resource)) {
    const ctx = emptyContext("FORBIDDEN", "forbidden", correlationId, {
      ...base,
      relationship: linked,
      role: roleFor(linked),
      activeAthleteId: linked.athleteId,
    });
    logGateway(ctx);
    return ctx;
  }

  let athlete: AthleteRecord | null;
  try {
    athlete = await store.findAthleteById(linked.athleteId);
  } catch (err) {
    const ctx = emptyContext("SERVER_ERROR", reasonFromUnknown(err), correlationId, {
      ...base,
      relationship: linked,
      role: roleFor(linked),
      activeAthleteId: linked.athleteId,
    });
    logGateway(ctx);
    return ctx;
  }

  if (!athlete) {
    const ctx = emptyContext("SERVER_ERROR", "db_unavailable", correlationId, {
      ...base,
      relationship: linked,
      role: roleFor(linked),
      activeAthleteId: linked.athleteId,
    });
    logGateway(ctx);
    return ctx;
  }

  if (user.activeAthleteId !== athlete.id) {
    try {
      await store.setActiveAthleteId(user.id, athlete.id);
    } catch {
      // Selection still resolved for this request; next call retries persist.
    }
  }

  const complete = isCanonicalProfileComplete(athlete);
  const profile: CanonicalAthleteProfileView = {
    classification: athlete.classification,
    primarySport: athlete.primarySport,
    positionCode: athlete.positionCode,
    gradYear: athlete.gradYear,
    homeState: athlete.homeState,
  };
  const prefill = asPrefill(athlete, linked, user.fullName);
  const authorizedPatch = {
    ...base,
    activeAthleteId: athlete.id,
    role: roleFor(linked),
    authorized: true,
    profile,
    prefill,
    user,
    relationship: linked,
    athlete,
    setupStatus: complete ? ("complete" as const) : ("incomplete" as const),
  };

  if (!complete) {
    const ctx = emptyContext("PROFILE_INCOMPLETE", "profile_incomplete", correlationId, {
      ...authorizedPatch,
    });
    logGateway(ctx);
    return ctx;
  }

  const legal = readLegalDocumentsStatus();
  if (legal.ready) {
    try {
      const acknowledgements = await store.listPolicyAcknowledgementsForUser(
        user.id,
      );
      if (
        !acknowledgementsMatchCurrentPolicies({
          legalReady: true,
          acknowledgements,
          currentPrivacyVersion: legal.privacyVersion,
          currentTermsVersion: legal.termsVersion,
        })
      ) {
        const ctx = emptyContext(
          "CONSENT_UPDATE_REQUIRED",
          "consent_update_required",
          correlationId,
          { ...authorizedPatch, consentStatus: "stale" },
        );
        logGateway(ctx);
        return ctx;
      }
    } catch (err) {
      const ctx = emptyContext("SERVER_ERROR", reasonFromUnknown(err), correlationId, {
        ...authorizedPatch,
        consentStatus: "unknown",
      });
      logGateway(ctx);
      return ctx;
    }
  }

  const ctx = emptyContext("READY", "ready", correlationId, {
    ...authorizedPatch,
    consentStatus: legal.ready ? "current" : "unknown",
  });
  logGateway(ctx);
  return ctx;
}

export function toPublicAthleteContext(context: ActiveAthleteContext): {
  status: AthleteContextStatus;
  reasonCode: AthleteContextReasonCode;
  correlationId: string;
  athleteId: string | null;
  role: AthleteContextRole | null;
  setupStatus: ActiveAthleteContext["setupStatus"];
  consentStatus: ActiveAthleteContext["consentStatus"];
  profile: CanonicalAthleteProfileView | null;
} {
  const revealAthlete =
    context.authorized &&
    (context.status === "READY" ||
      context.status === "PROFILE_INCOMPLETE" ||
      context.status === "CONSENT_UPDATE_REQUIRED");
  return {
    status: context.status,
    reasonCode: context.reasonCode,
    correlationId: context.correlationId,
    athleteId: revealAthlete ? context.activeAthleteId : null,
    role: revealAthlete ? context.role : null,
    setupStatus: context.setupStatus,
    consentStatus: context.consentStatus,
    profile: revealAthlete ? context.profile : null,
  };
}

export function accessContextFromReady(
  context: ActiveAthleteContext,
): AthleteAccessContext & { athleteId: string } {
  if (
    !context.user ||
    !context.relationship ||
    !context.activeAthleteId ||
    !context.authorized
  ) {
    throw new OwnershipAuthorizationError();
  }
  return {
    user: context.user,
    relationship: context.relationship,
    effectiveScope: intersectScopes(
      context.relationship.permissionScope,
      RELATIONSHIP_PERMISSION_CEILINGS[context.relationship.relationshipType],
    ),
    athleteId: context.activeAthleteId,
  };
}
