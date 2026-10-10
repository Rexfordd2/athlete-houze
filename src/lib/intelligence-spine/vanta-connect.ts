import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import {
  athleteExternalIdentities,
  athleteSourceConnectIntents,
} from "@/db/schema";
import {
  disconnectExternalIdentity,
  upsertConsentedIdentity,
} from "./identity";

export const VANTA_SOURCE_APP = "vanta" as const;
export const VANTA_CONNECT_LINKED_BY = "vanta_connect" as const;
const CONNECT_CODE_TTL_MS = 15 * 60 * 1000;
const CONNECT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function hashConnectCode(code: string): string {
  return createHash("sha256")
    .update(`vanta-connect:${code.trim().toUpperCase()}`)
    .digest("hex");
}

export const VANTA_PAIRING_CODE_RE = /^AHVT-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

function generateConnectCode(): string {
  const bytes = randomBytes(8);
  let out = "";
  for (const byte of bytes) {
    out += CONNECT_CODE_ALPHABET[byte % CONNECT_CODE_ALPHABET.length];
  }
  return `AHVT-${out.slice(0, 4)}-${out.slice(4, 8)}`;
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

export type VantaConnectionView = {
  sourceApp: "vanta";
  status:
    | "disabled"
    | "not_connected"
    | "pending"
    | "connected"
    | "disconnected";
  enrollmentKind: "none" | "canary" | "production";
  externalAthleteId: string | null;
  consentedAt: string | null;
  disconnectedAt: string | null;
  reason: string;
};

export async function createVantaConnectIntent(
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
    sourceApp: VANTA_SOURCE_APP,
    codeHash,
    createdByUserId: input.createdByUserId,
    expiresAt,
  });

  return { code, expiresAt: expiresAt.toISOString() };
}

export async function completeVantaConnect(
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
    }
  | {
      ok: false;
      errorCode:
        | "CONNECT_CODE_INVALID"
        | "CONNECT_CODE_EXPIRED"
        | "CONNECT_CODE_USED"
        | "IDENTITY_CONFLICT"
        | "BACKFILL_NOT_ALLOWED";
    }
> {
  // Historical Vanta assessments stay private until a later consented
  // backfill path is independently reviewed. Preview pairing refuses it.
  if (input.backfillConsented) {
    return { ok: false, errorCode: "BACKFILL_NOT_ALLOWED" };
  }

  const now = input.now ?? new Date();
  const presentedHash = hashConnectCode(input.connectCode);
  const intents = await db
    .select()
    .from(athleteSourceConnectIntents)
    .where(
      and(
        eq(athleteSourceConnectIntents.sourceApp, VANTA_SOURCE_APP),
        isNull(athleteSourceConnectIntents.consumedAt),
      ),
    )
    .orderBy(desc(athleteSourceConnectIntents.createdAt))
    .limit(50);

  const intent = intents.find((row) => safeEqualHex(row.codeHash, presentedHash));
  if (!intent) {
    return { ok: false, errorCode: "CONNECT_CODE_INVALID" };
  }
  if (intent.expiresAt.getTime() <= now.getTime()) {
    return { ok: false, errorCode: "CONNECT_CODE_EXPIRED" };
  }
  if (intent.consumedAt) {
    return { ok: false, errorCode: "CONNECT_CODE_USED" };
  }

  const [claim] = await db
    .update(athleteSourceConnectIntents)
    .set({
      consumedAt: now,
      consumedByExternalId: input.externalAthleteId,
    })
    .where(
      and(
        eq(athleteSourceConnectIntents.id, intent.id),
        isNull(athleteSourceConnectIntents.consumedAt),
        gt(athleteSourceConnectIntents.expiresAt, now),
      ),
    )
    .returning({ id: athleteSourceConnectIntents.id });
  if (!claim) return { ok: false, errorCode: "CONNECT_CODE_USED" };

  const linked = await upsertConsentedIdentity(db, {
    athleteId: intent.athleteId,
    sourceApp: VANTA_SOURCE_APP,
    externalAthleteId: input.externalAthleteId,
    linkedBy: VANTA_CONNECT_LINKED_BY,
    backfillConsented: false,
    metadata: { enrollmentKind: "production" },
  });
  if (!linked.ok) {
    return { ok: false, errorCode: "IDENTITY_CONFLICT" };
  }

  return {
    ok: true,
    athleteId: intent.athleteId,
    identityId: linked.identityId,
  };
}

export async function disconnectVantaConnection(
  db: DbExecutor,
  athleteId: string,
) {
  return disconnectExternalIdentity(db, {
    athleteId,
    sourceApp: VANTA_SOURCE_APP,
  });
}

export async function loadVantaConnectionView(
  db: DbExecutor,
  athleteId: string,
  opts?: { ingestConfigured?: boolean; now?: Date },
): Promise<VantaConnectionView> {
  const [mapping] = await db
    .select()
    .from(athleteExternalIdentities)
    .where(
      and(
        eq(athleteExternalIdentities.athleteId, athleteId),
        eq(athleteExternalIdentities.sourceApp, VANTA_SOURCE_APP),
      ),
    )
    .limit(1);

  const [pendingIntent] = await db
    .select()
    .from(athleteSourceConnectIntents)
    .where(
      and(
        eq(athleteSourceConnectIntents.athleteId, athleteId),
        eq(athleteSourceConnectIntents.sourceApp, VANTA_SOURCE_APP),
        isNull(athleteSourceConnectIntents.consumedAt),
      ),
    )
    .orderBy(desc(athleteSourceConnectIntents.createdAt))
    .limit(1);

  const now = opts?.now ?? new Date();
  const pendingLive =
    pendingIntent && pendingIntent.expiresAt.getTime() > now.getTime();
  const mappingMeta = (mapping?.metadata ?? {}) as Record<string, unknown>;
  const productionEnrollment =
    mapping?.linkedBy === VANTA_CONNECT_LINKED_BY &&
    mappingMeta.enrollmentKind !== "canary";

  const enrollmentKind: VantaConnectionView["enrollmentKind"] =
    productionEnrollment ? "production" : "none";

  const base = {
    sourceApp: VANTA_SOURCE_APP,
    enrollmentKind,
    externalAthleteId: mapping?.externalAthleteId ?? null,
    consentedAt: mapping?.consentedAt?.toISOString() ?? null,
    disconnectedAt: mapping?.disconnectedAt?.toISOString() ?? null,
  } as const;

  if (opts?.ingestConfigured === false) {
    return {
      ...base,
      status: "disabled",
      reason:
        "Vanta ingest is disabled until ingest credentials are configured on Athlete Houze.",
    };
  }

  if (mapping?.status === "disconnected") {
    return {
      ...base,
      status: "disconnected",
      reason:
        "Vanta was disconnected. Existing private evidence stays stored; new assessment updates are not attached until you connect again.",
    };
  }

  if (mapping?.status === "linked" && mapping.consentedAt && productionEnrollment) {
    return {
      ...base,
      status: "connected",
      reason:
        "Consented Vanta account is linked. Premium trial access still requires a separate operator-activated Proof Sprint grant.",
    };
  }

  if (pendingLive) {
    return {
      ...base,
      status: "pending",
      reason:
        "A pairing code is waiting. Sign in to Vanta and redeem it from the Athlete Houze section. Mapping is not complete.",
    };
  }

  return {
    ...base,
    status: "not_connected",
    reason:
      "No consented Vanta production account is linked. A claimed Houze athlete ID is not ownership proof.",
  };
}
