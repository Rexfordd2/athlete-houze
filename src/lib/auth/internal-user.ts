import "server-only";

import { currentUser } from "@clerk/nextjs/server";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { isCloudflareWorkersRuntime } from "@/lib/recruiting-board/recruiting-engine-mode";
import { withSchemaReadiness, isSchemaNotReadyError } from "@/lib/db/schema-readiness";
import {
  AuthenticationRequiredError,
  AuthRuntimeError,
  requireAuthenticatedIdentity,
} from "./identity";
import { assertP3SyntheticWriteSubjectAllowed } from "@/lib/deployment/p3-synthetic-write-guard";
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

export type InternalUserProvisionStage =
  | "lookup"
  | "create"
  | "create_conflict";

/**
 * Authenticated Clerk session whose internal user row could not be resolved.
 * Must not be mapped to SIGNED_OUT.
 */
export class InternalUserProvisioningError extends Error {
  readonly status = 503 as const;
  readonly stage: InternalUserProvisionStage;
  readonly sqlState: string | null;

  constructor(
    stage: InternalUserProvisionStage,
    sqlState: string | null = null,
    message = "Could not provision authenticated user",
  ) {
    super(message);
    this.name = "InternalUserProvisioningError";
    this.stage = stage;
    this.sqlState = sqlState;
  }
}

function readSqlState(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as { code?: unknown; sqlState?: unknown };
  const code = candidate.code ?? candidate.sqlState;
  if (typeof code === "string") return code;
  if (error instanceof Error && error.cause && error.cause !== error) {
    return readSqlState(error.cause);
  }
  return null;
}

function isUniqueViolation(error: unknown): boolean {
  if (readSqlState(error) === "23505") return true;
  const message = error instanceof Error ? error.message : String(error);
  return /unique_clerk_subject|unique_email|duplicate key|unique constraint/i.test(
    message,
  );
}

function logProvision(
  stage: InternalUserProvisionStage | "session_missing" | "auth_runtime",
  sqlState: string | null,
): void {
  console.info(
    "[internal-user]",
    `stage=${stage}`,
    `sqlstate=${sqlState ?? "none"}`,
  );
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
 * OpenNext Cloudflare uses nodejs_compat. `CLOUDFLARE_WORKERS` / `NEXT_RUNTIME=edge`
 * are often unset, so the recruiting-engine helper alone misses production.
 * WebSocketPair is present only on the Worker isolate — skip the Clerk Backend
 * profile fetch there (same intent as the Save Board CPU path).
 */
function shouldSkipClerkProfileFetch(): boolean {
  if (isCloudflareWorkersRuntime()) return true;
  return (
    typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair ===
    "function"
  );
}

/**
 * Map verified Clerk subject → internal users row.
 * Idempotent under concurrent create via unique clerk_subject.
 * Does not grant athlete access.
 */
function assertUsableUser(user: InternalUserRecord): InternalUserRecord {
  if (user.accountStatus === "disabled") {
    throw new AccountDisabledError();
  }
  return user;
}

async function recoverAfterCreateConflict(
  store: OwnershipStore,
  subject: string,
  email: string,
  sqlState: string | null,
): Promise<InternalUserRecord> {
  const raced = await store.findUserByClerkSubject(subject);
  if (raced) return assertUsableUser(raced);

  const placeholder = placeholderEmailForSubject(subject);
  if (email !== placeholder) {
    logProvision("create_conflict", sqlState);
    throw new InternalUserProvisioningError("create_conflict", sqlState);
  }

  const byPlaceholder = await store.findUserByEmail(placeholder);
  if (!byPlaceholder) {
    logProvision("create_conflict", sqlState);
    throw new InternalUserProvisioningError("create_conflict", sqlState);
  }
  if (
    byPlaceholder.clerkSubject &&
    byPlaceholder.clerkSubject !== subject
  ) {
    logProvision("create_conflict", sqlState);
    throw new InternalUserProvisioningError("create_conflict", sqlState);
  }
  if (!byPlaceholder.clerkSubject) {
    return assertUsableUser(await store.linkClerkSubject(byPlaceholder.id, subject));
  }
  return assertUsableUser(byPlaceholder);
}

/**
 * Map verified Clerk subject → internal users row.
 * Idempotent under concurrent create via unique clerk_subject.
 * Does not grant athlete access.
 * Unexpected DB failures stay provisioning errors — never SIGNED_OUT.
 */
export async function getOrCreateAuthenticatedUser(
  store: OwnershipStore,
): Promise<InternalUserRecord> {
  const identity = await requireAuthenticatedIdentity();
  const subject = identity.subject;
  assertP3SyntheticWriteSubjectAllowed(subject);

  // `users.clerk_subject` arrives in migration 0018. Until it is applied this
  // lookup raises undefined_column; surface it as a controlled not-ready state
  // instead of a 500 on every protected request.
  let existing: InternalUserRecord | null;
  try {
    existing = await withSchemaReadiness(
      () => store.findUserByClerkSubject(subject),
      "findUserByClerkSubject",
    );
  } catch (error) {
    if (error instanceof AuthenticationRequiredError) throw error;
    if (error instanceof AccountDisabledError) throw error;
    if (error instanceof AuthRuntimeError) throw error;
    if (isSchemaNotReadyError(error)) throw error;
    logProvision("lookup", readSqlState(error));
    throw new InternalUserProvisioningError("lookup", readSqlState(error));
  }
  if (existing) {
    return assertUsableUser(existing);
  }

  let clerkEmail: string | null = null;
  let clerkName: string | null = null;
  // Workers Save Board path: skip Clerk Backend profile fetch to cut a
  // subrequest + JSON parse. Identity remains auth()-only; intake supplies name.
  if (!shouldSkipClerkProfileFetch()) {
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
  } catch (error) {
    if (error instanceof AccountDisabledError) throw error;
    if (isUniqueViolation(error)) {
      return recoverAfterCreateConflict(store, subject, email, readSqlState(error));
    }
    const raced = await store.findUserByClerkSubject(subject).catch(() => null);
    if (raced) {
      return assertUsableUser(raced);
    }
    logProvision("create", readSqlState(error));
    throw new InternalUserProvisioningError("create", readSqlState(error));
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
