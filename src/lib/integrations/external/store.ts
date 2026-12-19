import { createHash, randomUUID } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  athleteSourceConnectIntents,
  athletes,
  externalImportBatches,
  externalProviderConnections,
} from "@/db/schema";
import { persistAthleteSignals } from "../persist";
import {
  evaluateConnectEligibility,
  externalSourceKey,
  getExternalProvider,
  type ExternalProviderId,
  type HouzeConnectPath,
} from "./catalog";
import { importExternalFile, type ImportResult } from "./importers";
import {
  OAUTH_STATE_TTL_MS,
  decryptToken,
  encryptToken,
  generateOAuthState,
  hashOAuthState,
  oauthReadiness,
  refreshAccessToken,
  type FetchLike,
  type OAuthEnv,
  type OAuthProviderId,
  type TokenSet,
} from "./oauth";
import { normalizeProfileReference } from "./profile-links";
import {
  deregisterPolarUser,
  fetchPolarExercises,
  fetchWhoopRecoveries,
  registerPolarUser,
  type ProviderFetchResult,
} from "./provider-sync";
import { observationsToSignals } from "./to-signals";
import { buildExternalAppsView, type ExternalAppsView } from "./view";

/**
 * Database side of outside-app connections. Every function takes an athlete
 * id that the caller has already authorized (owner with consent rights).
 */

export class ExternalConnectError extends Error {
  constructor(
    readonly code:
      | "unknown_provider"
      | "not_eligible"
      | "invalid_reference"
      | "not_configured"
      | "not_connected"
      | "state_invalid",
    message: string,
    readonly detail?: string,
  ) {
    super(message);
    this.name = "ExternalConnectError";
  }
}

async function athleteClassification(db: DbExecutor, athleteId: string): Promise<string> {
  const [row] = await db
    .select({ classification: athletes.classification })
    .from(athletes)
    .where(eq(athletes.id, athleteId))
    .limit(1);
  // Unknown athlete: treat as the stricter case.
  return row?.classification ?? "high_school";
}

async function requireEligible(
  db: DbExecutor,
  athleteId: string,
  providerId: string,
  path: HouzeConnectPath,
) {
  const provider = getExternalProvider(providerId);
  if (!provider) throw new ExternalConnectError("unknown_provider", "Unknown app.");
  const eligibility = evaluateConnectEligibility({
    provider,
    path,
    athleteClassification: await athleteClassification(db, athleteId),
  });
  if (!eligibility.ok) {
    throw new ExternalConnectError(
      "not_eligible",
      eligibility.reason === "health_data_adult_only"
        ? "Health and recovery data can only be connected by adult athletes for now."
        : "This app can't be connected that way.",
      eligibility.reason,
    );
  }
  return provider;
}

// ---------------------------------------------------------------------------
// Connection view (never returns tokens)

export type ExternalConnectionView = {
  provider: ExternalProviderId;
  status: string;
  reference: string | null;
  kind: string | null;
  verifiedByHouze: false;
  consentedAt: string | null;
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
  lastErrorCode: string | null;
};

export async function listExternalConnections(
  db: DbExecutor,
  athleteId: string,
): Promise<ExternalConnectionView[]> {
  const rows = await db
    .select()
    .from(externalProviderConnections)
    .where(eq(externalProviderConnections.athleteId, athleteId));
  return rows
    .filter((row) => row.status !== "disconnected")
    .map((row) => ({
      provider: row.provider as ExternalProviderId,
      status: row.status,
      reference: row.status === "self_reported" ? row.externalUserId : null,
      kind: typeof row.metadata?.kind === "string" ? row.metadata.kind : null,
      verifiedByHouze: false as const,
      consentedAt: row.consentedAt?.toISOString() ?? null,
      lastSyncAt: row.lastSyncAt?.toISOString() ?? null,
      lastSyncStatus: row.lastSyncStatus,
      lastErrorCode: row.lastErrorCode,
    }));
}

// ---------------------------------------------------------------------------
// Profile links and self-reported IDs

export async function saveProfileReference(
  db: DbExecutor,
  input: { athleteId: string; provider: string; value: string; userId: string | null; now?: Date },
) {
  const ref = normalizeProfileReference(input.provider, input.value);
  if (!ref.ok) throw new ExternalConnectError("invalid_reference", ref.reason);
  await requireEligible(db, input.athleteId, ref.provider, ref.kind);
  const now = input.now ?? new Date();
  const metadata = { kind: ref.kind, verified: false };
  await db
    .insert(externalProviderConnections)
    .values({
      athleteId: input.athleteId,
      provider: ref.provider,
      status: "self_reported",
      externalUserId: ref.value,
      connectedByUserId: input.userId,
      consentedAt: now,
      metadata,
    })
    .onConflictDoUpdate({
      target: [externalProviderConnections.athleteId, externalProviderConnections.provider],
      set: {
        status: "self_reported",
        externalUserId: ref.value,
        connectedByUserId: input.userId,
        consentedAt: now,
        disconnectedAt: null,
        accessTokenSealed: null,
        refreshTokenSealed: null,
        tokenExpiresAt: null,
        metadata,
        updatedAt: now,
      },
    });
  return { provider: ref.provider, kind: ref.kind, reference: ref.display };
}

// ---------------------------------------------------------------------------
// File import

export type ImportOutcome = {
  batchId: string;
  result: Omit<ImportResult, "observations">;
  signalsWritten: number;
};

export async function importExternalFileForAthlete(
  db: DbExecutor,
  input: {
    athleteId: string;
    provider: string;
    kind: string;
    text: string;
    userId: string | null;
    now?: Date;
  },
): Promise<ImportOutcome> {
  await requireEligible(db, input.athleteId, input.provider, "file_import");
  const now = input.now ?? new Date();
  const result = importExternalFile({ provider: input.provider, kind: input.kind, text: input.text });
  const batchId = randomUUID();
  let signalsWritten = 0;
  if (result.ok && result.observations.length > 0) {
    const signals = observationsToSignals({
      athleteId: input.athleteId,
      observations: result.observations,
      eventId: `ext-import:${batchId}`,
      ingestedAt: now,
      now,
    });
    signalsWritten = (await persistAthleteSignals(db, signals)).written;
  }
  const summary: Omit<ImportResult, "observations"> = {
    ok: result.ok,
    provider: result.provider,
    kind: result.kind,
    rowsRead: result.rowsRead,
    rowsUsed: result.rowsUsed,
    skipped: result.skipped.slice(0, 50),
    unmappedColumns: result.unmappedColumns,
    ignoredColumns: result.ignoredColumns,
    warnings: result.warnings,
    error: result.error,
  };
  await db.insert(externalImportBatches).values({
    id: batchId,
    athleteId: input.athleteId,
    provider: result.provider,
    kind: result.kind,
    fileSha256: createHash("sha256").update(input.text, "utf8").digest("hex"),
    fileBytes: Buffer.byteLength(input.text, "utf8"),
    rowsRead: result.rowsRead,
    rowsUsed: result.rowsUsed,
    rowsSkipped: result.skipped.length,
    signalsWritten,
    status: result.ok ? "completed" : "rejected",
    errorCode: result.ok ? null : "import_rejected",
    createdByUserId: input.userId,
    metadata: {
      unmappedColumns: result.unmappedColumns.slice(0, 40),
      warnings: result.warnings.slice(0, 20),
    },
  });
  return { batchId, result: summary, signalsWritten };
}

// ---------------------------------------------------------------------------
// OAuth state (reuses the short-lived connect intents table)

export async function createOAuthState(
  db: DbExecutor,
  input: { athleteId: string; provider: OAuthProviderId; userId: string; now?: Date },
): Promise<string> {
  await requireEligible(db, input.athleteId, input.provider, "oauth_connect");
  const now = input.now ?? new Date();
  const state = generateOAuthState();
  await db.insert(athleteSourceConnectIntents).values({
    athleteId: input.athleteId,
    sourceApp: externalSourceKey(input.provider),
    codeHash: hashOAuthState(input.provider, state),
    createdByUserId: input.userId,
    expiresAt: new Date(now.getTime() + OAUTH_STATE_TTL_MS),
  });
  return state;
}

/** One use only, bound to the user who started it. Returns the athlete id or null. */
export async function consumeOAuthState(
  db: DbExecutor,
  input: { provider: OAuthProviderId; state: string; userId: string; now?: Date },
): Promise<string | null> {
  const now = input.now ?? new Date();
  const [row] = await db
    .update(athleteSourceConnectIntents)
    .set({ consumedAt: now })
    .where(
      and(
        eq(athleteSourceConnectIntents.codeHash, hashOAuthState(input.provider, input.state)),
        eq(athleteSourceConnectIntents.sourceApp, externalSourceKey(input.provider)),
        eq(athleteSourceConnectIntents.createdByUserId, input.userId),
        isNull(athleteSourceConnectIntents.consumedAt),
        gt(athleteSourceConnectIntents.expiresAt, now),
      ),
    )
    .returning({ athleteId: athleteSourceConnectIntents.athleteId });
  return row?.athleteId ?? null;
}

function polarMemberId(athleteId: string): string {
  return createHash("sha256").update(`polar-member:${athleteId}`).digest("hex").slice(0, 32);
}

export async function saveOAuthConnection(
  db: DbExecutor,
  input: {
    athleteId: string;
    provider: OAuthProviderId;
    tokens: TokenSet;
    userId: string;
    env?: OAuthEnv;
    fetchImpl?: FetchLike;
    now?: Date;
  },
): Promise<{ ok: true } | { ok: false; errorCode: string }> {
  // Re-check at callback time: classification may have changed.
  await requireEligible(db, input.athleteId, input.provider, "oauth_connect");
  const readiness = oauthReadiness(input.provider, input.env);
  if (!readiness.ready) throw new ExternalConnectError("not_configured", "This connection isn't set up yet.");
  const now = input.now ?? new Date();

  if (input.provider === "polar") {
    const registered = await registerPolarUser({
      accessToken: input.tokens.accessToken,
      memberId: polarMemberId(input.athleteId),
      fetchImpl: input.fetchImpl,
    });
    if (!registered.ok) return registered;
  }

  const values = {
    status: "connected" as const,
    externalUserId: input.tokens.externalUserId,
    scopes: input.tokens.scope,
    accessTokenSealed: encryptToken(input.tokens.accessToken, readiness.encryptionKey),
    refreshTokenSealed: input.tokens.refreshToken
      ? encryptToken(input.tokens.refreshToken, readiness.encryptionKey)
      : null,
    tokenExpiresAt: input.tokens.expiresAt,
    connectedByUserId: input.userId,
    consentedAt: now,
    disconnectedAt: null,
    lastErrorCode: null,
    metadata: { kind: "oauth" },
    updatedAt: now,
  };
  try {
    await db
      .insert(externalProviderConnections)
      .values({ athleteId: input.athleteId, provider: input.provider, ...values })
      .onConflictDoUpdate({
        target: [externalProviderConnections.athleteId, externalProviderConnections.provider],
        set: values,
      });
  } catch (error) {
    // Partial unique index: this provider account is already connected to another athlete.
    if ((error as { code?: string } | null)?.code === "23505") {
      return { ok: false, errorCode: "ACCOUNT_IN_USE" };
    }
    throw error;
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Sync

const REFRESH_MARGIN_MS = 2 * 60 * 1000;

export async function syncExternalConnection(
  db: DbExecutor,
  input: {
    athleteId: string;
    provider: OAuthProviderId;
    env?: OAuthEnv;
    fetchImpl?: FetchLike;
    now?: Date;
  },
): Promise<{ ok: true; signalsWritten: number; skipped: number } | { ok: false; errorCode: string }> {
  await requireEligible(db, input.athleteId, input.provider, "oauth_connect");
  const readiness = oauthReadiness(input.provider, input.env);
  if (!readiness.ready) throw new ExternalConnectError("not_configured", "This connection isn't set up yet.");
  const now = input.now ?? new Date();
  const [row] = await db
    .select()
    .from(externalProviderConnections)
    .where(
      and(
        eq(externalProviderConnections.athleteId, input.athleteId),
        eq(externalProviderConnections.provider, input.provider),
      ),
    )
    .limit(1);
  if (!row || row.status === "disconnected" || row.status === "self_reported" || !row.accessTokenSealed) {
    throw new ExternalConnectError("not_connected", "This app isn't connected.");
  }

  const markFailure = async (errorCode: string) => {
    await db
      .update(externalProviderConnections)
      .set({
        status: errorCode === "AUTH_EXPIRED" ? "authorization_expired" : row.status,
        lastSyncAt: now,
        lastSyncStatus: "failed",
        lastErrorCode: errorCode,
        updatedAt: now,
      })
      .where(eq(externalProviderConnections.id, row.id));
    return { ok: false as const, errorCode };
  };

  let accessToken = decryptToken(row.accessTokenSealed, readiness.encryptionKey);
  if (!accessToken) return markFailure("TOKEN_UNREADABLE");

  const expiresSoon = row.tokenExpiresAt && row.tokenExpiresAt.getTime() - now.getTime() < REFRESH_MARGIN_MS;
  if (expiresSoon) {
    const refresh = row.refreshTokenSealed ? decryptToken(row.refreshTokenSealed, readiness.encryptionKey) : null;
    if (!refresh) return markFailure("AUTH_EXPIRED");
    const refreshed = await refreshAccessToken({
      provider: input.provider,
      refreshToken: refresh,
      clientId: readiness.clientId,
      clientSecret: readiness.clientSecret,
      fetchImpl: input.fetchImpl,
      now,
    });
    if (!refreshed.ok) return markFailure("AUTH_EXPIRED");
    accessToken = refreshed.tokens.accessToken;
    // WHOOP rotates refresh tokens: store the new pair before anything else.
    await db
      .update(externalProviderConnections)
      .set({
        accessTokenSealed: encryptToken(refreshed.tokens.accessToken, readiness.encryptionKey),
        refreshTokenSealed: refreshed.tokens.refreshToken
          ? encryptToken(refreshed.tokens.refreshToken, readiness.encryptionKey)
          : row.refreshTokenSealed,
        tokenExpiresAt: refreshed.tokens.expiresAt,
        updatedAt: now,
      })
      .where(eq(externalProviderConnections.id, row.id));
  }

  let fetched: ProviderFetchResult;
  if (input.provider === "polar") {
    fetched = await fetchPolarExercises({ accessToken, fetchImpl: input.fetchImpl });
  } else {
    const since = row.lastSyncAt
      ? new Date(row.lastSyncAt.getTime() - 3 * 24 * 60 * 60 * 1000)
      : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    fetched = await fetchWhoopRecoveries({ accessToken, since, fetchImpl: input.fetchImpl });
  }
  if (!fetched.ok) return markFailure(fetched.errorCode);

  const signals = observationsToSignals({
    athleteId: input.athleteId,
    observations: fetched.observations,
    eventId: `ext-sync:${input.provider}:${now.toISOString()}`,
    ingestedAt: now,
    now,
  });
  const { written } = await persistAthleteSignals(db, signals);
  await db
    .update(externalProviderConnections)
    .set({
      status: "connected",
      lastSyncAt: now,
      lastSyncStatus: "ok",
      lastErrorCode: null,
      updatedAt: now,
    })
    .where(eq(externalProviderConnections.id, row.id));
  return { ok: true, signalsWritten: written, skipped: fetched.skipped };
}

// ---------------------------------------------------------------------------
// Disconnect

/**
 * Deletes stored tokens and the link. Signals already imported stay with the
 * athlete (they are the athlete's own data) unless deleteSignals is true.
 */
export async function disconnectExternalProvider(
  db: DbExecutor,
  input: {
    athleteId: string;
    provider: string;
    env?: OAuthEnv;
    fetchImpl?: FetchLike;
    now?: Date;
  },
): Promise<{ disconnected: boolean; providerNotified: boolean }> {
  const provider = getExternalProvider(input.provider);
  if (!provider) throw new ExternalConnectError("unknown_provider", "Unknown app.");
  const now = input.now ?? new Date();
  const [row] = await db
    .select()
    .from(externalProviderConnections)
    .where(
      and(
        eq(externalProviderConnections.athleteId, input.athleteId),
        eq(externalProviderConnections.provider, provider.id),
      ),
    )
    .limit(1);
  if (!row || row.status === "disconnected") return { disconnected: false, providerNotified: false };

  let providerNotified = false;
  if (provider.id === "polar" && row.accessTokenSealed && row.externalUserId) {
    const readiness = oauthReadiness("polar", input.env);
    const token = readiness.ready ? decryptToken(row.accessTokenSealed, readiness.encryptionKey) : null;
    if (token) {
      providerNotified = await deregisterPolarUser({
        accessToken: token,
        polarUserId: row.externalUserId,
        fetchImpl: input.fetchImpl,
      });
    }
  }

  await db
    .update(externalProviderConnections)
    .set({
      status: "disconnected",
      externalUserId: null,
      accessTokenSealed: null,
      refreshTokenSealed: null,
      tokenExpiresAt: null,
      disconnectedAt: now,
      updatedAt: now,
    })
    .where(eq(externalProviderConnections.id, row.id));
  return { disconnected: true, providerNotified };
}

// ---------------------------------------------------------------------------
// Screen view

export async function loadExternalAppsView(
  db: DbExecutor,
  athleteId: string,
  env?: OAuthEnv,
): Promise<ExternalAppsView> {
  const [classification, connections] = await Promise.all([
    athleteClassification(db, athleteId),
    listExternalConnections(db, athleteId),
  ]);
  return buildExternalAppsView({ athleteClassification: classification, connections, env });
}
