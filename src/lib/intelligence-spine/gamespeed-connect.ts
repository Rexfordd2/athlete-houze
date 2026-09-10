import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  appReports,
  athleteExternalIdentities,
  athleteSourceConnectIntents,
} from "@/db/schema";
import {
  disconnectExternalIdentity,
  upsertConsentedIdentity,
} from "./identity";
import { persistLinkedGamespeedEvidence } from "./gamespeed-evidence";

export const GAMESPEED_SOURCE_APP = "gamespeed" as const;
const CONNECT_CODE_TTL_MS = 15 * 60 * 1000;
const CONNECT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function hashConnectCode(code: string): string {
  return createHash("sha256")
    .update(`gamespeed-connect:${code.trim().toUpperCase()}`)
    .digest("hex");
}

function generateConnectCode(): string {
  const bytes = randomBytes(8);
  let out = "";
  for (const byte of bytes) {
    out += CONNECT_CODE_ALPHABET[byte % CONNECT_CODE_ALPHABET.length];
  }
  return `AHGS-${out}`;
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

export type GamespeedConnectionView = {
  sourceApp: "gamespeed";
  status:
    | "disabled"
    | "not_connected"
    | "pending"
    | "connected"
    | "disconnected";
  externalAthleteId: string | null;
  consentedAt: string | null;
  backfillConsentedAt: string | null;
  lastSyncAt: string | null;
  disconnectedAt: string | null;
  linkedReportCount: number;
  reason: string;
};

export async function createGamespeedConnectIntent(
  db: DbExecutor,
  input: {
    athleteId: string;
    createdByUserId: string | null;
    now?: Date;
  },
): Promise<{ code: string; expiresAt: string }> {
  const now = input.now ?? new Date();
  const expiresAt = new Date(now.getTime() + CONNECT_CODE_TTL_MS);
  const code = generateConnectCode();
  const codeHash = hashConnectCode(code);

  await db.insert(athleteSourceConnectIntents).values({
    athleteId: input.athleteId,
    sourceApp: GAMESPEED_SOURCE_APP,
    codeHash,
    createdByUserId: input.createdByUserId,
    expiresAt,
  });

  return { code, expiresAt: expiresAt.toISOString() };
}

export async function completeGamespeedConnect(
  db: DbExecutor,
  input: {
    connectCode: string;
    externalAthleteId: string;
    backfillConsented: boolean;
    now?: Date;
  },
): Promise<
  | {
      ok: true;
      athleteId: string;
      identityId: string;
      reattachedCount: number;
    }
  | {
      ok: false;
      errorCode:
        | "CONNECT_CODE_INVALID"
        | "CONNECT_CODE_EXPIRED"
        | "CONNECT_CODE_USED"
        | "IDENTITY_CONFLICT";
    }
> {
  const now = input.now ?? new Date();
  const presentedHash = hashConnectCode(input.connectCode);
  const intents = await db
    .select()
    .from(athleteSourceConnectIntents)
    .where(
      and(
        eq(athleteSourceConnectIntents.sourceApp, GAMESPEED_SOURCE_APP),
        isNull(athleteSourceConnectIntents.consumedAt),
      ),
    )
    .orderBy(desc(athleteSourceConnectIntents.createdAt))
    .limit(50);

  const intent = intents.find((row) => safeEqualHex(row.codeHash, presentedHash));
  if (!intent) {
    return { ok: false, errorCode: "CONNECT_CODE_INVALID" };
  }
  if (intent.expiresAt.getTime() < now.getTime()) {
    return { ok: false, errorCode: "CONNECT_CODE_EXPIRED" };
  }
  if (intent.consumedAt) {
    return { ok: false, errorCode: "CONNECT_CODE_USED" };
  }

  const linked = await upsertConsentedIdentity(db, {
    athleteId: intent.athleteId,
    sourceApp: GAMESPEED_SOURCE_APP,
    externalAthleteId: input.externalAthleteId,
    linkedBy: "gamespeed_connect",
    backfillConsented: input.backfillConsented,
  });
  if (!linked.ok) {
    return { ok: false, errorCode: "IDENTITY_CONFLICT" };
  }

  await db
    .update(athleteSourceConnectIntents)
    .set({
      consumedAt: now,
      consumedByExternalId: input.externalAthleteId,
    })
    .where(eq(athleteSourceConnectIntents.id, intent.id));

  const reattachedCount = await reattachUnresolvedGamespeedReports(db, {
    athleteId: intent.athleteId,
    externalAthleteId: input.externalAthleteId,
  });

  return {
    ok: true,
    athleteId: intent.athleteId,
    identityId: linked.identityId,
    reattachedCount,
  };
}

export async function disconnectGamespeedConnection(
  db: DbExecutor,
  athleteId: string,
) {
  return disconnectExternalIdentity(db, {
    athleteId,
    sourceApp: GAMESPEED_SOURCE_APP,
  });
}

export async function reattachUnresolvedGamespeedReports(
  db: DbExecutor,
  input: { athleteId: string; externalAthleteId: string },
): Promise<number> {
  const pending = await db
    .select()
    .from(appReports)
    .where(
      and(
        eq(appReports.sourceApp, GAMESPEED_SOURCE_APP),
        eq(appReports.externalAthleteId, input.externalAthleteId),
      ),
    );

  let count = 0;
  for (const report of pending) {
    if (report.identityStatus === "linked" && report.athleteId === input.athleteId) {
      continue;
    }
    if (report.athleteId && report.athleteId !== input.athleteId) {
      continue;
    }
    await db
      .update(appReports)
      .set({
        athleteId: input.athleteId,
        identityStatus: "linked",
        processingStatus: "accepted",
      })
      .where(eq(appReports.id, report.id));
    await persistLinkedGamespeedEvidence(db, {
      reportId: report.id,
      athleteId: input.athleteId,
      eventId: report.eventId,
      occurredAt: report.occurredAt,
      payload: report.payload,
      units: report.units,
    });
    count += 1;
  }
  return count;
}

export async function loadGamespeedConnectionView(
  db: DbExecutor,
  athleteId: string,
  opts?: { ingestConfigured?: boolean; now?: Date },
): Promise<GamespeedConnectionView> {
  const ingestConfigured = opts?.ingestConfigured;
  const [mapping] = await db
    .select()
    .from(athleteExternalIdentities)
    .where(
      and(
        eq(athleteExternalIdentities.athleteId, athleteId),
        eq(athleteExternalIdentities.sourceApp, GAMESPEED_SOURCE_APP),
      ),
    )
    .limit(1);

  const linkedReports = await db
    .select({ id: appReports.id })
    .from(appReports)
    .where(
      and(
        eq(appReports.athleteId, athleteId),
        eq(appReports.sourceApp, GAMESPEED_SOURCE_APP),
        eq(appReports.identityStatus, "linked"),
      ),
    );

  const [pendingIntent] = await db
    .select()
    .from(athleteSourceConnectIntents)
    .where(
      and(
        eq(athleteSourceConnectIntents.athleteId, athleteId),
        eq(athleteSourceConnectIntents.sourceApp, GAMESPEED_SOURCE_APP),
        isNull(athleteSourceConnectIntents.consumedAt),
      ),
    )
    .orderBy(desc(athleteSourceConnectIntents.createdAt))
    .limit(1);

  const now = opts?.now ?? new Date();
  const pendingLive =
    pendingIntent && pendingIntent.expiresAt.getTime() > now.getTime();

  const base = {
    sourceApp: GAMESPEED_SOURCE_APP,
    externalAthleteId: mapping?.externalAthleteId ?? null,
    consentedAt: mapping?.consentedAt?.toISOString() ?? null,
    backfillConsentedAt: mapping?.backfillConsentedAt?.toISOString() ?? null,
    lastSyncAt: mapping?.lastSyncAt?.toISOString() ?? null,
    disconnectedAt: mapping?.disconnectedAt?.toISOString() ?? null,
    linkedReportCount: linkedReports.length,
  } as const;

  if (ingestConfigured === false) {
    return {
      ...base,
      status: "disabled",
      reason:
        "GameSpeed ingest is disabled until source-scoped credentials are configured on Athlete Houze.",
    };
  }

  if (mapping?.status === "disconnected") {
    return {
      ...base,
      status: "disconnected",
      reason:
        "GameSpeed was disconnected. Existing private evidence stays stored; new rounds are not attached until you connect again.",
    };
  }

  if (mapping?.status === "linked" && mapping.consentedAt) {
    if (linkedReports.length === 0) {
      return {
        ...base,
        status: "not_connected",
        reason:
          "Accounts are linked with consent. Connected requires a saved GameSpeed round that has been stored for this athlete.",
      };
    }
    return {
      ...base,
      status: "connected",
      reason: "Consented GameSpeed account is linked and rounds have been stored.",
    };
  }

  if (pendingLive) {
    return {
      ...base,
      status: "pending",
      reason:
        "A pairing code is waiting. Sign in to GameSpeed and redeem it from the Athlete Houze section. Mapping is not complete.",
    };
  }

  return {
    ...base,
    status: "not_connected",
    reason:
      "No consented GameSpeed account is linked. Opening GameSpeed is not a data integration.",
  };
}
