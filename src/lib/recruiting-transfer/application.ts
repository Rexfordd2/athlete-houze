import "server-only";
import { createHash, randomUUID } from "node:crypto";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { postgresConnectTimeoutSeconds } from "@/db/loopback-connect-timeout";
import * as schema from "@/db/schema";
import type { AuthorizedBoardSession } from "@/lib/auth/authorize-board-session";
import type { RecruitingBoardSession } from "@/lib/recruiting-board/types";
import { createDrizzleFitMapDecisionStore } from "@/lib/fitmap/store-drizzle";
import { upsertFitMapDecisionForBoard } from "@/lib/fitmap/persist-decision";
import { findBoardTargetForFitMap, type FitMapDecisionKind } from "@/lib/fitmap/decisions";
import { assertDevelopmentTransferTarget, type RecruitingTransferEvent, type ShortlistDecision } from "./contract";
import { asDrizzleQueryable } from "./drizzle-queryable";
import { enqueueRecruitingChange } from "./houze-outbox";
import { deliverOutboxEvent } from "./deliver";

export function recruitingTransferApplicationEnabled(): boolean {
  return process.env.AH_RECRUITING_TRANSFER_MODE === "development";
}

/** Opt-in local application path only; hosted databases and preview stay refused. */
export function recruitingTransferApplicationConfig() {
  if (!recruitingTransferApplicationEnabled()) throw new Error("Recruiting transfer is disabled");
  const targetUrl = process.env.NIL_ROSTER_RECRUITING_TRANSFER_URL ?? "";
  assertDevelopmentTransferTarget(targetUrl);
  const raw = process.env.DATABASE_URL ?? "";
  const url = new URL(raw);
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !["127.0.0.1", "localhost"].includes(url.hostname) || decodeURIComponent(url.pathname) !== "/athlete_houze_transfer_dev" || url.search || url.hash) {
    throw new Error("Recruiting transfer application requires its named local database");
  }
  const secret = process.env.APP_REPORT_HMAC_SECRET_NIL_ROSTER;
  if (!secret) throw new Error("Recruiting transfer secret is missing");
  return { databaseUrl: raw, targetUrl, secret };
}

export const transferDecision: Record<FitMapDecisionKind, ShortlistDecision> = {
  keep: "interested", drop: "pass", compare: "hold", needs_review: "hold",
};

export async function saveFitMapDecisionAndTransfer(input: {
  access: AuthorizedBoardSession;
  session: RecruitingBoardSession;
  targetId: string;
  decision: string;
  explanation?: string;
}) {
  const config = recruitingTransferApplicationConfig();
  if (input.access.via === "claim") throw new Error("Sign in before linking recruiting work");
  const target = findBoardTargetForFitMap(input.session, input.targetId);
  if (!target) throw new Error("Target is not on the owned board");
  const client = postgres(config.databaseUrl, { max: 1, prepare: false, connect_timeout: postgresConnectTimeoutSeconds(config.databaseUrl) });
  const database = drizzle(client, { schema });
  try {
    const queued = await database.transaction(async (tx) => {
      const q = asDrizzleQueryable(tx);
      // Identity comes from the existing consented pairing, never the PATCH body.
      const links = await q.unsafe<{ external_athlete_id: string }>(
        `SELECT external_athlete_id FROM athlete_external_identities
         WHERE athlete_id = $1 AND source_app = 'nil_roster' AND status = 'linked'
           AND linked_by = 'nil_roster_connect' AND consented_at IS NOT NULL
           AND disconnected_at IS NULL FOR SHARE`, [input.access.athleteId]);
      if (links.length !== 1 || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(links[0].external_athlete_id)) throw new Error("Connect the owned NIL Roster account before transferring recruiting work");
      const sessions = await q.unsafe<{ id: string }>(
        `SELECT id FROM recruiting_board_sessions WHERE id = $1 AND athlete_id = $2 FOR SHARE`,
        [input.session.id, input.access.athleteId]);
      if (sessions.length !== 1) throw new Error("Owned athlete session binding is missing");
      const program = createHash("sha256").update(target.organizationId ?? target.id).digest("hex").slice(0, 48);
      const changeKey = `shortlist:${program}`;
      await q.unsafe("SELECT pg_advisory_xact_lock(hashtext($1))", [`${input.access.athleteId}:${changeKey}`]);
      const revisions = await q.unsafe<{ revision: number }>(
        `SELECT COALESCE(MAX(GREATEST(source_revision, COALESCE((bound_ack->>'appliedRevision')::int,0))),0)::int AS revision
         FROM recruiting_transfer_outbox WHERE athlete_id = $1 AND change_key = $2`, [input.access.athleteId, changeKey]);
      const decision = await upsertFitMapDecisionForBoard({
        store: createDrizzleFitMapDecisionStore(tx), session: input.session,
        targetId: input.targetId, decision: input.decision, explanation: input.explanation,
        decidedByUserId: input.access.userId,
      });
      const event: RecruitingTransferEvent = {
        schemaVersion: "1.0.0", eventType: "recruiting.change.recorded", sourceApp: "athlete_houze",
        sourceEnvironment: "development", eventId: randomUUID(), idempotencyKey: randomUUID(),
        houzeAthleteId: input.access.athleteId, externalAthleteId: links[0].external_athlete_id,
        changeKey, sourceRevision: revisions[0].revision + 1, occurredAt: decision.updatedAt,
        recruitingChange: { kind: "shortlist_decision", decision: transferDecision[decision.decision], programKey: `program:${program}`, programName: decision.organizationName.trim().slice(0, 80) },
      };
      await enqueueRecruitingChange(q, event);
      return { decision, event, accountId: links[0].external_athlete_id };
    });
    const delivery = await deliverOutboxEvent(asDrizzleQueryable(database), {
      eventId: queued.event.eventId, expectedNilAccountId: queued.accountId,
      targetUrl: config.targetUrl, secret: config.secret,
    });
    return { decision: queued.decision, recruitingTransfer: { status: delivery.delivered ? "delivered" : "pending", eventId: queued.event.eventId } };
  } finally { await client.end(); }
}
