import "server-only";

import { redirect } from "next/navigation";
import {
  getOwnershipStore,
  resolveOwnedAthleteAccessForSession,
  requireAthleteReadAccess,
  type AthleteAccessContext,
} from "@/lib/auth";
import { AuthenticationRequiredError } from "@/lib/auth/identity";
import { AccountDisabledError, OwnershipAuthorizationError } from "@/lib/auth/internal-user";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";
import { LEGAL_CONFIGURATION_ERROR_CODE } from "@/lib/privacy/legal-configuration-error";
import {
  AthleteGatewayError,
  accessContextFromReady,
  resolveActiveAthleteContext,
} from "./active-athlete-context";
import { CANONICAL_SETUP_ROUTE } from "./canonical-setup-schema";
import { sanitizeReturnPath } from "./safe-redirect";

export { resolveActiveAthleteContext } from "./active-athlete-context";

/**
 * Active athlete id from the server gateway.
 * Auth/server failures throw — they are never returned as "no athlete".
 */
export async function resolvePrimaryOwnedAthleteId(): Promise<string | null> {
  const context = await resolveActiveAthleteContext();
  if (context.status === "SIGNED_OUT") {
    throw new AuthenticationRequiredError();
  }
  if (context.status === "SERVER_ERROR") {
    throw new AthleteGatewayError(context.reasonCode, context.correlationId);
  }
  if (context.status === "FORBIDDEN") {
    throw new OwnershipAuthorizationError();
  }
  if (
    context.status === "READY" ||
    context.status === "PROFILE_INCOMPLETE" ||
    context.status === "CONSENT_UPDATE_REQUIRED"
  ) {
    return context.activeAthleteId;
  }
  return null;
}

export async function requirePrimaryOwnedAthleteRead(
  resource = "journey",
): Promise<AthleteAccessContext & { athleteId: string }> {
  const context = await resolveActiveAthleteContext({ resource });
  if (context.status === "SIGNED_OUT") {
    throw new AuthenticationRequiredError();
  }
  if (context.status === "SERVER_ERROR") {
    throw new AthleteGatewayError(context.reasonCode, context.correlationId);
  }
  if (context.status === "FORBIDDEN") {
    throw new OwnershipAuthorizationError();
  }
  if (context.status !== "READY" || !context.activeAthleteId) {
    throw new OwnershipAuthorizationError();
  }
  return accessContextFromReady(context);
}

function setupUrl(reason?: string): string {
  if (!reason) return CANONICAL_SETUP_ROUTE;
  return `${CANONICAL_SETUP_ROUTE}?reason=${encodeURIComponent(reason)}`;
}

/** Page helper — maps gateway states to sign-in, Setup, access-denied, or Retry. */
export async function requirePageAthleteAccess(opts?: {
  resource?: string;
  signInRedirect?: string;
  setupPath?: string;
}): Promise<AthleteAccessContext & { athleteId: string }> {
  const setupPath = opts?.setupPath ?? CANONICAL_SETUP_ROUTE;
  const context = await resolveActiveAthleteContext({
    resource: opts?.resource ?? "journey",
  });

  switch (context.status) {
    case "SIGNED_OUT":
      redirect(opts?.signInRedirect ?? "/sign-in");
      break;
    case "NO_ATHLETE_LINK":
      if (!isPrivateOnboardingLegalAllowed()) {
        redirect(setupUrl(LEGAL_CONFIGURATION_ERROR_CODE));
      }
      redirect(setupPath);
      break;
    case "PROFILE_INCOMPLETE":
      redirect(setupUrl("PROFILE_INCOMPLETE"));
      break;
    case "CONSENT_UPDATE_REQUIRED":
      redirect(setupUrl("POLICY_UPDATE"));
      break;
    case "SERVER_ERROR":
      throw new AthleteGatewayError(context.reasonCode, context.correlationId);
    case "FORBIDDEN":
      redirect("/dashboard/access-denied");
      break;
    case "READY":
      return accessContextFromReady(context);
    default:
      throw new AthleteGatewayError("db_unavailable", context.correlationId);
  }
}

export async function requirePageSessionAccess(sessionId: string): Promise<{
  athleteId: string;
  userId: string;
}> {
  const store = getOwnershipStore();
  const context = await resolveActiveAthleteContext({
    resource: "recruiting_board",
  });
  if (context.status === "SIGNED_OUT") {
    redirect("/sign-in");
  }
  if (context.status === "SERVER_ERROR") {
    throw new AthleteGatewayError(context.reasonCode, context.correlationId);
  }
  if (context.status === "NO_ATHLETE_LINK") {
    redirect(CANONICAL_SETUP_ROUTE);
  }
  if (context.status === "PROFILE_INCOMPLETE") {
    redirect(setupUrl("PROFILE_INCOMPLETE"));
  }
  if (context.status === "CONSENT_UPDATE_REQUIRED") {
    redirect(setupUrl("POLICY_UPDATE"));
  }
  if (context.status === "FORBIDDEN" || !context.user) {
    redirect("/dashboard/access-denied");
  }

  try {
    const resolved = await resolveOwnedAthleteAccessForSession(
      store,
      sessionId,
      context.user.id,
    );
    if (!resolved) {
      redirect("/dashboard/access-denied");
    }
    await requireAthleteReadAccess(store, resolved.athleteId, "recruiting_board", {
      user: context.user,
      relationship: resolved.relationship,
    });
    return { athleteId: resolved.athleteId, userId: context.user.id };
  } catch (err) {
    if (
      err instanceof AuthenticationRequiredError ||
      err instanceof AccountDisabledError
    ) {
      redirect("/sign-in");
    }
    if (err instanceof OwnershipAuthorizationError) {
      redirect("/dashboard/access-denied");
    }
    throw err;
  }
}

export function deepLinkAfterAuth(requestedPath: string | null | undefined): string {
  return sanitizeReturnPath(requestedPath) ?? "/dashboard";
}
