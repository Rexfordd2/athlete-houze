import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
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
import { isNilCanaryReport } from "./nil-roster-privacy";
import { isStaleNilOpportunityDelivery } from "./nil-roster-revisions";

export const NIL_ROSTER_SOURCE_APP = "nil_roster" as const;
export const NIL_ROSTER_CONNECT_LINKED_BY = "nil_roster_connect" as const;
const CONNECT_CODE_TTL_MS = 15 * 60 * 1000;
const CONNECT_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function hashConnectCode(code: string): string {
  return createHash("sha256")
    .update(`nil-roster-connect:${code.trim().toUpperCase()}`)
    .digest("hex");
}

export const NIL_ROSTER_PAIRING_CODE_RE = /^AHNR-[A-Z2-9]{4}-[A-Z2-9]{4}$/;

function generateConnectCode(): string {
  const bytes = randomBytes(8);
  let out = "";
  for (const byte of bytes) {
    out += CONNECT_CODE_ALPHABET[byte % CONNECT_CODE_ALPHABET.length];
  }
  return `AHNR-${out.slice(0, 4)}-${out.slice(4, 8)}`;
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

export type NilRosterConnectionView = {
  sourceApp: "nil_roster";
  status:
    | "disabled"
    | "not_connected"
    | "pending"
    | "connected"
    | "disconnected";
  enrollmentKind: "none" | "canary" | "production";
  externalAthleteId: string | null;
  consentedAt: string | null;
  backfillConsentedAt: string | null;
  lastSyncAt: string | null;
  disconnectedAt: string | null;
  linkedReportCount: number;
  productionReportCount: number;
  canaryReportCount: number;
  reason: string;
};

export async function createNilRosterConnectIntent(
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
    sourceApp: NIL_ROSTER_SOURCE_APP,
    codeHash,
    createdByUserId: input.createdByUserId,
    expiresAt,
  });

  return { code, expiresAt: expiresAt.toISOString() };
}

export async function completeNilRosterConnect(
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
        | "IDENTITY_CONFLICT"
        | "CANARY_ID_NOT_ALLOWED";
    }
> {
  if (isNilCanaryReport({ externalAthleteId: input.externalAthleteId })) {
    return { ok: false, errorCode: "CANARY_ID_NOT_ALLOWED" };
  }

  const now = input.now ?? new Date();
  const presentedHash = hashConnectCode(input.connectCode);
  const intents = await db
    .select()
    .from(athleteSourceConnectIntents)
    .where(
      and(
        eq(athleteSourceConnectIntents.sourceApp, NIL_ROSTER_SOURCE_APP),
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

  // Claim the one-use intent atomically BEFORE linking identity. Two
  // concurrent callers must never redeem the same code for two accounts.
  // This deliberately burns a code if later linking fails: the guardian
  // can issue another code after review rather than risking replay.
  const [claim] = await db
    .update(athleteSourceConnectIntents)
    .set({
      consumedAt: now,
      consumedByExternalId: input.externalAthleteId,
    })
    .where(and(
      eq(athleteSourceConnectIntents.id, intent.id),
      isNull(athleteSourceConnectIntents.consumedAt),
      gt(athleteSourceConnectIntents.expiresAt, now),
    ))
    .returning({ id: athleteSourceConnectIntents.id });
  if (!claim) return { ok: false, errorCode: "CONNECT_CODE_USED" };

  const linked = await upsertConsentedIdentity(db, {
    athleteId: intent.athleteId,
    sourceApp: NIL_ROSTER_SOURCE_APP,
    externalAthleteId: input.externalAthleteId,
    linkedBy: NIL_ROSTER_CONNECT_LINKED_BY,
    backfillConsented: input.backfillConsented,
    metadata: { enrollmentKind: "production" },
  });
  if (!linked.ok) {
    return { ok: false, errorCode: "IDENTITY_CONFLICT" };
  }

  // Historical NIL reports are private source data. Do not attach any
  // pre-link events unless the athlete explicitly opted into backfill.
  const reattachedCount = input.backfillConsented
    ? await reattachUnresolvedNilRosterReports(db, {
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

export async function disconnectNilRosterConnection(
  db: DbExecutor,
  athleteId: string,
) {
  return disconnectExternalIdentity(db, {
    athleteId,
    sourceApp: NIL_ROSTER_SOURCE_APP,
  });
}

export async function reattachUnresolvedNilRosterReports(
  db: DbExecutor,
  input: { athleteId: string; externalAthleteId: string },
): Promise<number> {
  const pending = await db
    .select()
    .from(appReports)
    .where(
      and(
        eq(appReports.sourceApp, NIL_ROSTER_SOURCE_APP),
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
    count += 1;
  }
  return count;
}

export function classifyNilReportEnrollment(report: {
  externalAthleteId: string;
  payload: Record<string, unknown>;
  sourceEnvironment: string;
}): "canary" | "production" {
  return isNilCanaryReport(report) ? "canary" : "production";
}

export async function loadNilRosterConnectionView(
  db: DbExecutor,
  athleteId: string,
  opts?: { ingestConfigured?: boolean; now?: Date },
): Promise<NilRosterConnectionView> {
  const ingestConfigured = opts?.ingestConfigured;
  const [mapping] = await db
    .select()
    .from(athleteExternalIdentities)
    .where(
      and(
        eq(athleteExternalIdentities.athleteId, athleteId),
        eq(athleteExternalIdentities.sourceApp, NIL_ROSTER_SOURCE_APP),
      ),
    )
    .limit(1);

  const linkedReports = await db
    .select()
    .from(appReports)
    .where(
      and(
        eq(appReports.athleteId, athleteId),
        eq(appReports.sourceApp, NIL_ROSTER_SOURCE_APP),
        eq(appReports.identityStatus, "linked"),
      ),
    );

  const productionReports = linkedReports.filter(
    (report) =>
      classifyNilReportEnrollment(report) === "production" &&
      report.eventType === "nil.opportunity.updated",
  );
  const canaryReports = linkedReports.filter((report) =>
    classifyNilReportEnrollment(report) === "canary",
  );

  const [pendingIntent] = await db
    .select()
    .from(athleteSourceConnectIntents)
    .where(
      and(
        eq(athleteSourceConnectIntents.athleteId, athleteId),
        eq(athleteSourceConnectIntents.sourceApp, NIL_ROSTER_SOURCE_APP),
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
    mapping?.linkedBy === NIL_ROSTER_CONNECT_LINKED_BY &&
    mappingMeta.enrollmentKind !== "canary" &&
    !isNilCanaryReport({
      externalAthleteId: mapping?.externalAthleteId,
      linkedBy: mapping?.linkedBy,
    });

  const enrollmentKind: NilRosterConnectionView["enrollmentKind"] =
    productionEnrollment
      ? "production"
      : mapping && isNilCanaryReport({
          externalAthleteId: mapping.externalAthleteId,
          linkedBy: mapping.linkedBy,
        })
        ? "canary"
        : "none";

  const base = {
    sourceApp: NIL_ROSTER_SOURCE_APP,
    enrollmentKind,
    externalAthleteId: mapping?.externalAthleteId ?? null,
    consentedAt: mapping?.consentedAt?.toISOString() ?? null,
    backfillConsentedAt: mapping?.backfillConsentedAt?.toISOString() ?? null,
    lastSyncAt: mapping?.lastSyncAt?.toISOString() ?? null,
    disconnectedAt: mapping?.disconnectedAt?.toISOString() ?? null,
    linkedReportCount: linkedReports.length,
    productionReportCount: productionReports.length,
    canaryReportCount: canaryReports.length,
  } as const;

  if (ingestConfigured === false) {
    return {
      ...base,
      status: "disabled",
      reason:
        "NIL Roster ingest is disabled until ingest credentials are configured on Athlete Houze.",
    };
  }

  if (mapping?.status === "disconnected") {
    return {
      ...base,
      status: "disconnected",
      reason:
        "NIL Roster was disconnected. Existing private evidence stays stored; new opportunity updates are not attached until you connect again.",
    };
  }

  if (mapping?.status === "linked" && mapping.consentedAt && productionEnrollment) {
    if (productionReports.length === 0) {
      return {
        ...base,
        status: "not_connected",
        reason:
          "Accounts are linked with consent. Connected requires an owned production nil.opportunity.updated delivery for this athlete. A canary-only result is not enough.",
      };
    }
    return {
      ...base,
      status: "connected",
      reason:
        "Consented NIL Roster account is linked and a production opportunity update has been stored. Opportunity activity is not athletic merit or guaranteed earnings.",
    };
  }

  if (enrollmentKind === "canary") {
    return {
      ...base,
      status: "not_connected",
      reason:
        "Synthetic canary delivery is active for testing. Canary is not production enrollment and does not mark NIL Roster Connected.",
    };
  }

  if (pendingLive) {
    return {
      ...base,
      status: "pending",
      reason:
        "A pairing code is waiting. Sign in to NIL Roster / Athlete Ledger and redeem it from the Athlete Houze section. Mapping is not complete.",
    };
  }

  return {
    ...base,
    status: "not_connected",
    reason:
      "No consented NIL Roster production account is linked. A claimed Houze athlete ID is not ownership proof.",
  };
}

export function markStaleNilRevision(opts: {
  incomingOccurredAt: Date;
  currentOccurredAt: Date | null;
}): "current" | "stale_out_of_order" {
  return isStaleNilOpportunityDelivery({
    incomingOccurredAt: opts.incomingOccurredAt,
    currentOccurredAt: opts.currentOccurredAt,
  })
    ? "stale_out_of_order"
    : "current";
}
