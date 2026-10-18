/**
 * Local socket rehearsal of the real ingest receiver.
 * Uses the disposable database created by the migration rehearsal.
 * Never reads DATABASE_URL and never contacts a hosted database.
 */
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../src/db/schema";
import { ingestAppReport } from "../src/lib/intelligence-spine/ingest";
import {
  gamespeedRoundFixture,
  nilOpportunityFixture,
  vantaAssessmentFixture,
} from "../src/lib/intelligence-spine/fixtures";
import { validateAppReport } from "../src/lib/intelligence-spine/contract";
import {
  assembleAthleteIntelligence,
  listReportsForAthlete,
} from "../src/lib/intelligence-spine/assemble";
import { assessCrossAppEvent } from "../src/lib/integrations/cross-app-event";

const sql = postgres({
  host: process.env.LOCAL_REHEARSAL_HOST ?? "/var/run/postgresql",
  user: process.env.LOCAL_REHEARSAL_USER ?? "ubuntu",
  database: process.env.LOCAL_REHEARSAL_DATABASE ?? "ah_migrate_clean",
  max: 1,
  onnotice: () => undefined,
});
const db = drizzle(sql, { schema });

function body(input: Record<string, unknown>) {
  const rawBody = JSON.stringify(input);
  return { rawBody, parsedJson: JSON.parse(rawBody) as unknown };
}

async function main() {
  await sql`delete from users where email = 'ingest-synthetic@example.test'`;
  const [user] = await db
    .insert(schema.users)
    .values({
      email: "ingest-synthetic@example.test",
      fullName: "Synthetic Athlete",
      role: "athlete",
    })
    .returning();
  const [otherUser] = await db
    .insert(schema.users)
    .values({
      email: "ingest-other@example.test",
      fullName: "Other Athlete",
      role: "athlete",
    })
    .returning();
  const [athlete] = await db
    .insert(schema.athletes)
    .values({
      userId: user.id,
      displayName: "Synthetic Basketball Athlete",
      gradYear: 2028,
      primarySport: "basketball",
    })
    .returning();
  const [other] = await db
    .insert(schema.athletes)
    .values({
      userId: otherUser.id,
      displayName: "Other Soccer Athlete",
      gradYear: 2027,
      primarySport: "soccer",
    })
    .returning();

  const links = [
    ["gamespeed", "gs-synthetic-1"],
    ["vanta", "vanta-synthetic-1"],
    ["nil_roster", "nil-synthetic-1"],
  ] as const;
  for (const [sourceApp, externalAthleteId] of links) {
    await db.insert(schema.athleteExternalIdentities).values({
      athleteId: athlete.id,
      sourceApp,
      externalAthleteId,
      status: "linked",
      linkedBy: "local-rehearsal",
      consentedAt: new Date(),
    });
  }

  const gamespeed = gamespeedRoundFixture({
    eventId: "gamespeed-evt-local-0001",
    externalAthleteId: "gs-synthetic-1",
    athleteId: athlete.id,
    idempotencyKey: "gamespeed:round:local-0001",
    payload: {
      title: "Reaction practice round",
      summary: "Source-attested practice round. Not verified athletic merit.",
      metrics: { score: 84, misses: 3, accuracy: 0.91, best_streak: 12 },
      attributes: { client_round_id: "local-0001", mode: "reaction", sport: "basketball" },
    },
  });
  const vanta = vantaAssessmentFixture({
    eventId: "vanta-evt-local-0001",
    externalAthleteId: "vanta-synthetic-1",
    athleteId: athlete.id,
    idempotencyKey: "vanta:assessment:local-0001",
    payload: {
      title: "Hip hinge assessment",
      summary: "Movement-specific coach review. Not a blended athleticism score.",
      measurements: [{ name: "hip_hinge", value: 3, unit: "score" }],
      domainHints: ["movement_quality"],
    },
    provenance: {
      sourceReferences: [{ type: "vanta_assessment", id: "local-hinge-1" }],
      verificationStatus: "operator_verified",
    },
  });
  const nil = nilOpportunityFixture({
    eventId: "nil-evt-local-0001",
    externalAthleteId: "nil-synthetic-1",
    athleteId: athlete.id,
    idempotencyKey: "nil:opportunity:local-0001",
    payload: {
      title: "Local opportunity event",
      summary: "Consented recruiting opportunity. Not income and not an offer.",
      attributes: { sourceRevision: "local-1" },
    },
  });

  const accepted = {
    gamespeed: await ingestAppReport(db, body(gamespeed)),
    vanta: await ingestAppReport(db, body(vanta)),
    nil: await ingestAppReport(db, body(nil)),
  };
  const replay = await ingestAppReport(db, body(gamespeed));
  const reports = await listReportsForAthlete(db, athlete.id);
  const otherReports = await listReportsForAthlete(db, other.id);
  const intelligence = await assembleAthleteIntelligence(db, {
    athleteId: athlete.id,
    viewerRole: "athlete",
    persist: false,
  });
  const secretsContract = validateAppReport({
    ...gamespeed,
    sourceApp: "secrets_to_athleticism",
    eventType: "learning.completed",
  });
  const secretsGate = assessCrossAppEvent({
    source: "secrets_to_athleticism",
    trustedOrigin: true,
    athleteId: athlete.id,
    sport: "basketball",
    activity: "learning module",
    sourceEventId: "secrets-local-1",
    idempotencyKey: "secrets:completion:local-1",
    occurredAt: new Date().toISOString(),
    evidenceClass: "learning_completion",
    confidence: 1,
    consentGranted: true,
    scope: "development",
    sourceVersion: "completion-only-1",
  });

  const report = {
    athleteId: athlete.id,
    primarySport: athlete.primarySport,
    accepted,
    replay,
    storedForAthlete: reports.map((row) => ({
      sourceApp: row.sourceApp,
      athleteId: row.athleteId,
      identityStatus: row.identityStatus,
      processingStatus: row.processingStatus,
      eventType: row.eventType,
    })),
    otherAthleteReportCount: otherReports.length,
    intelligence: {
      reportCount: intelligence.sync?.reduce((sum, row) => sum + row.reportCount, 0) ?? null,
      sync: intelligence.sync,
      connectivity: intelligence.connectivity?.map((row) => ({
        sourceApp: row.sourceApp,
        status: row.status,
      })),
    },
    secretsContractAccepted: secretsContract.ok,
    secretsGate,
    liveSenders: "BLOCKED",
  };
  console.log(JSON.stringify(report, null, 2));
  const ok =
    accepted.gamespeed.status === "accepted" &&
    accepted.vanta.status === "accepted" &&
    accepted.nil.status === "accepted" &&
    replay.status === "duplicated" &&
    reports.length === 3 &&
    reports.every((row) => row.athleteId === athlete.id) &&
    otherReports.length === 0 &&
    secretsContract.ok === false &&
    secretsGate.accepted === true &&
    secretsGate.connected === false &&
    (report.intelligence.connectivity ?? []).every((row) => row.status !== "Connected");
  if (!ok) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await sql.end();
  });
