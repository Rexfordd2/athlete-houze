import "server-only";
import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { athleteExternalIdentities, recruitingTransferOutbox } from "@/db/schema";
import type { GraphAudience } from "@/lib/athlete-graph/visibility";
import { recruitingTransferApplicationConfig } from "./application";
import { recruitingGraphSummaries } from "./graph-projection";

export async function loadRecruitingGraphSummaries(db: DbExecutor, athleteId: string, audience?: GraphAudience) {
  // Transfer is still an isolated development feature; do not read candidate
  // tables on production, or expose private shortlist decisions to coaches.
  if (process.env.AH_RECRUITING_TRANSFER_MODE !== "development" || audience !== "athlete_self" || [process.env.APP_ENV, process.env.NODE_ENV, process.env.VERCEL_ENV].some((value) => value === "production" || value === "preview")) return [];
  try { recruitingTransferApplicationConfig(); } catch { return []; }
  const links = await db.select({ account: athleteExternalIdentities.externalAthleteId }).from(athleteExternalIdentities).where(and(
    eq(athleteExternalIdentities.athleteId, athleteId), eq(athleteExternalIdentities.sourceApp, "nil_roster"), eq(athleteExternalIdentities.status, "linked"),
    eq(athleteExternalIdentities.linkedBy, "nil_roster_connect"), isNotNull(athleteExternalIdentities.consentedAt), isNull(athleteExternalIdentities.disconnectedAt),
  )).limit(2);
  if (links.length !== 1) return [];
  const rows = await db.select({ athleteId: recruitingTransferOutbox.athleteId, status: recruitingTransferOutbox.status, payload: recruitingTransferOutbox.payload, boundAck: recruitingTransferOutbox.boundAck }).from(recruitingTransferOutbox)
    .where(and(eq(recruitingTransferOutbox.athleteId, athleteId), eq(recruitingTransferOutbox.status, "delivered"), isNotNull(recruitingTransferOutbox.boundAck)))
    .orderBy(desc(recruitingTransferOutbox.acknowledgedAt)).limit(100);
  return recruitingGraphSummaries(rows, athleteId, links[0].account);
}
