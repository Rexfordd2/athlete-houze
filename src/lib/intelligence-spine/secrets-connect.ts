import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  appReports,
  athleteExternalIdentities,
  athleteSourceConnectIntents,
} from "@/db/schema";
import { disconnectExternalIdentity, upsertConsentedIdentity } from "./identity";

export const SECRETS_SOURCE_APP = "secrets_to_athleticism" as const;
export const SECRETS_CONNECT_LINKED_BY = "secrets_connect" as const;
export const SECRETS_PAIRING_CODE_RE = /^AHSO-[A-Z2-9]{4}-[A-Z2-9]{4}$/;
const CONNECT_CODE_TTL_MS = 15 * 60 * 1000;
const CONNECT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function hashConnectCode(code: string): string {
  return createHash("sha256")
    .update(`secrets-connect:${code.trim().toUpperCase()}`)
    .digest("hex");
}

function generateConnectCode(): string {
  let out = "";
  for (const byte of randomBytes(8)) {
    out += CONNECT_CODE_ALPHABET[byte % CONNECT_CODE_ALPHABET.length];
  }
  return `AHSO-${out.slice(0, 4)}-${out.slice(4, 8)}`;
}

function safeEqualHex(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) {
    timingSafeEqual(aBuf, aBuf);
    return false;
  }
  return timingSafeEqual(aBuf, bBuf);
}

export type SecretsConnectionView = {
  sourceApp: "secrets_to_athleticism";
  status: "not_connected" | "connected" | "disconnected" | "conflict";
  externalAthleteId: string | null;
  consentedAt: string | null;
  backfillConsentedAt: string | null;
  lastSyncAt: string | null;
  disconnectedAt: string | null;
  linkedReportCount: number;
};

export async function createSecretsConnectIntent(
  db: DbExecutor,
  input: { athleteId: string; createdByUserId: string | null; now?: Date },
): Promise<{ code: string; expiresAt: string }> {
  const now = input.now ?? new Date();
  const expiresAt = new Date(now.getTime() + CONNECT_CODE_TTL_MS);
  const code = generateConnectCode();
  await db.insert(athleteSourceConnectIntents).values({
    athleteId: input.athleteId,
    sourceApp: SECRETS_SOURCE_APP,
    codeHash: hashConnectCode(code),
    createdByUserId: input.createdByUserId,
    expiresAt,
  });
  return { code, expiresAt: expiresAt.toISOString() };
}

/**
 * Redeemed by the Secrets server for its signed-in account. The Houze
 * athlete comes only from the code an owner created. Backfill reattaches
 * unresolved learning completions only; it does not import conversations.
 */
export async function completeSecretsConnect(
  db: DbExecutor,
  input: {
    connectCode: string;
    externalAthleteId: string;
    backfillConsented: boolean;
    now?: Date;
  },
): Promise<
  | { ok: true; athleteId: string; identityId: string; reattachedCount: number }
  | {
      ok: false;
      errorCode:
        | "CONNECT_CODE_INVALID"
        | "CONNECT_CODE_EXPIRED"
        | "IDENTITY_CONFLICT"
        | "CONSENT_STORE_UNAVAILABLE";
    }
> {
  if (!SECRETS_PAIRING_CODE_RE.test(input.connectCode.trim().toUpperCase())) {
    return { ok: false, errorCode: "CONNECT_CODE_INVALID" };
  }
  const now = input.now ?? new Date();
  const presentedHash = hashConnectCode(input.connectCode);
  const intents = await db
    .select()
    .from(athleteSourceConnectIntents)
    .where(
      and(
        eq(athleteSourceConnectIntents.sourceApp, SECRETS_SOURCE_APP),
        eq(athleteSourceConnectIntents.codeHash, presentedHash),
        isNull(athleteSourceConnectIntents.consumedAt),
      ),
    )
    .orderBy(desc(athleteSourceConnectIntents.createdAt))
    .limit(1);

  const intent = intents.find((row) => safeEqualHex(row.codeHash, presentedHash));
  if (!intent) {
    return { ok: false, errorCode: "CONNECT_CODE_INVALID" };
  }
  if (intent.expiresAt.getTime() < now.getTime()) {
    return { ok: false, errorCode: "CONNECT_CODE_EXPIRED" };
  }

  // Atomically claim before linking. This also works on Neon HTTP, where
  // interactive Drizzle transactions are unavailable. A failed link consumes
  // the code deliberately; a fresh code is required rather than reopening it.
  const claimed = await db
    .update(athleteSourceConnectIntents)
    .set({ consumedAt: now, consumedByExternalId: input.externalAthleteId })
    .where(and(
      eq(athleteSourceConnectIntents.id, intent.id),
      isNull(athleteSourceConnectIntents.consumedAt),
      gte(athleteSourceConnectIntents.expiresAt, now),
    ))
    .returning({ id: athleteSourceConnectIntents.id });
  if (claimed.length !== 1) {
    return { ok: false, errorCode: "CONNECT_CODE_INVALID" };
  }

  const linked = await upsertConsentedIdentity(db, {
    athleteId: intent.athleteId,
    sourceApp: SECRETS_SOURCE_APP,
    externalAthleteId: input.externalAthleteId,
    linkedBy: SECRETS_CONNECT_LINKED_BY,
    backfillConsented: input.backfillConsented,
  });
  if (!linked.ok) {
    return {
      ok: false,
      errorCode:
        linked.reason === "consent_store_unavailable"
          ? "CONSENT_STORE_UNAVAILABLE"
          : "IDENTITY_CONFLICT",
    };
  }


  const reattachedCount = input.backfillConsented
    ? await reattachUnresolvedSecretsReports(db, {
        athleteId: intent.athleteId,
        externalAthleteId: input.externalAthleteId,
      })
    : 0;

  return {
    ok: true,
    athleteId: intent.athleteId,
    identityId: linked.identityId,
    reattachedCount,
  };
}

async function reattachUnresolvedSecretsReports(
  db: DbExecutor,
  input: { athleteId: string; externalAthleteId: string },
): Promise<number> {
  const pending = await db
    .select()
    .from(appReports)
    .where(
      and(
        eq(appReports.sourceApp, SECRETS_SOURCE_APP),
        eq(appReports.externalAthleteId, input.externalAthleteId),
      ),
    );
  let count = 0;
  for (const report of pending) {
    if (report.athleteId) continue;
    await db
      .update(appReports)
      .set({
        athleteId: input.athleteId,
        identityStatus: "linked",
        processingStatus: "accepted",
      })
      .where(eq(appReports.id, report.id));
    count += 1;
  }
  return count;
}

export async function disconnectSecretsConnection(db: DbExecutor, athleteId: string) {
  return disconnectExternalIdentity(db, {
    athleteId,
    sourceApp: SECRETS_SOURCE_APP,
  });
}

export async function loadSecretsConnectionView(
  db: DbExecutor,
  athleteId: string,
): Promise<SecretsConnectionView> {
  const [identity] = await db
    .select()
    .from(athleteExternalIdentities)
    .where(
      and(
        eq(athleteExternalIdentities.athleteId, athleteId),
        eq(athleteExternalIdentities.sourceApp, SECRETS_SOURCE_APP),
      ),
    )
    .orderBy(desc(athleteExternalIdentities.updatedAt))
    .limit(1);

  const linkedReports = await db
    .select({ id: appReports.id })
    .from(appReports)
    .where(
      and(
        eq(appReports.athleteId, athleteId),
        eq(appReports.sourceApp, SECRETS_SOURCE_APP),
        eq(appReports.identityStatus, "linked"),
      ),
    );

  const status: SecretsConnectionView["status"] = !identity
    ? "not_connected"
    : identity.status === "linked"
      ? "connected"
      : identity.status === "disconnected" || identity.status === "revoked"
        ? "disconnected"
        : "conflict";

  return {
    sourceApp: SECRETS_SOURCE_APP,
    status,
    externalAthleteId: identity?.externalAthleteId ?? null,
    consentedAt: identity?.consentedAt?.toISOString() ?? null,
    backfillConsentedAt: identity?.backfillConsentedAt?.toISOString() ?? null,
    lastSyncAt: identity?.lastSyncAt?.toISOString() ?? null,
    disconnectedAt: identity?.disconnectedAt?.toISOString() ?? null,
    linkedReportCount: linkedReports.length,
  };
}

