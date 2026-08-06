import "server-only";

import { currentUser } from "@clerk/nextjs/server";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { isCloudflareWorkersRuntime } from "@/lib/recruiting-board/recruiting-engine-mode";
import { withSchemaReadiness } from "@/lib/db/schema-readiness";
import {
  AuthenticationRequiredError,
  requireAuthenticatedIdentity,
} from "./identity";
import type { InternalUserRecord, OwnershipStore } from "./ownership-types";
import { redactOwnershipAuditMetadata } from "./ownership-memory-store";

export class AccountDisabledError extends Error {
  readonly status = 403 as const;

  constructor(message = "Account disabled") {
    super(message);
    this.name = "AccountDisabledError";
  }
}

export class OwnershipAuthorizationError extends Error {
  readonly status = 404 as const;

  constructor(message = "Not found") {
    super(message);
    this.name = "OwnershipAuthorizationError";
  }
}

/** Stable non-PII placeholder email when Clerk email is unavailable. */
export function placeholderEmailForSubject(subject: string): string {
  const safe = subject.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48) || "unknown";
  return `clerk-${safe}@users.internal.athletehouze`;
}

function safeDisplayName(fullName: string | null | undefined, fallback: string) {
  const trimmed = fullName?.trim();
  return trimmed && trimmed.length > 0 ? trimmed.slice(0, 120) : fallback;
}

function safeEmail(email: string | null | undefined, subject: string) {
  const trimmed = email?.trim().toLowerCase();
  if (trimmed && trimmed.includes("@") && trimmed.length <= 320) {
    return trimmed;
  }
  return placeholderEmailForSubject(subject);
}

/**
 * Map verified Clerk subject → internal users row.
 * Idempotent under concurrent create via unique clerk_subject.
 * Does not grant athlete access.
 */
export async function getOrCreateAuthenticatedUser(
  store: OwnershipStore,
): Promise<InternalUserRecord> {
  const identity = await requireAuthenticatedIdentity();
  const subject = identity.subject;

  // `users.clerk_subject` arrives in migration 0018. Until it is applied this
  // lookup raises undefined_column; surface it as a controlled not-ready state
  // instead of a 500 on every protected request.
  const existing = await withSchemaReadiness(
    () => store.findUserByClerkSubject(subject),
    "findUserByClerkSubject",
  );
  if (existing) {
    if (existing.accountStatus === "disabled") {
      throw new AccountDisabledError();
    }
    return existing;
  }

  let clerkEmail: string | null = null;
  let clerkName: string | null = null;
  // Workers Save Board path: skip Clerk Backend profile fetch to cut a
  // subrequest + JSON parse. Identity remains auth()-only; intake supplies name.
  if (!isCloudflareWorkersRuntime()) {
    try {
      const clerk = await currentUser();
      clerkEmail =
        clerk?.primaryEmailAddress?.emailAddress ??
        clerk?.emailAddresses?.[0]?.emailAddress ??
        null;
      clerkName = clerk?.fullName ?? clerk?.firstName ?? null;
    } catch {
      // Profile fields are optional; identity comes only from auth().
    }
  }

  const email = safeEmail(clerkEmail, subject);
  const fullName = safeDisplayName(clerkName, "Athlete");

  try {
    const created = await store.insertUser({
      email,
      fullName,
      clerkSubject: subject,
      role: "athlete",
    });
    try {
      await store.insertAudit({
        action: "internal_user_created",
        actorUserId: created.id,
        entityType: "user",
        entityId: created.id,
        summary: "Internal user created from Clerk subject",
        metadata: redactOwnershipAuditMetadata({ source: "clerk" }),
      });
    } catch {
      // Audit must not roll user creation into a false race failure.
    }
    return created;
  } catch {
    const raced = await store.findUserByClerkSubject(subject);
    if (raced) {
      if (raced.accountStatus === "disabled") {
        throw new AccountDisabledError();
      }
      return raced;
    }
    throw new AuthenticationRequiredError("Could not resolve authenticated user");
  }
}

export async function getCurrentInternalUser(
  store: OwnershipStore,
): Promise<InternalUserRecord | null> {
  try {
    return await getOrCreateAuthenticatedUser(store);
  } catch (err) {
    if (
      err instanceof AuthenticationRequiredError ||
      err instanceof AccountDisabledError
    ) {
      return null;
    }
    throw err;
  }
}

export async function requireCurrentInternalUser(
  store: OwnershipStore,
): Promise<InternalUserRecord> {
  return getOrCreateAuthenticatedUser(store);
}

/** Demo athlete UUID must never become private authenticated ownership. */
export function assertNotDemoAthleteOwnership(athleteId: string): void {
  if (athleteId === DEMO_ATHLETE_ID) {
    throw new OwnershipAuthorizationError();
  }
}
