/**
 * Proves the recruiting transfer against named local databases.
 *
 * Databases:
 *   athlete_houze_transfer_dev on 127.0.0.1
 *   nil_roster_transfer_dev on 127.0.0.1
 *
 * Does not read .env.local. Refuses any other database name.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import {
  DEV_MIGRATION_0039_CONFIRMATION,
  evaluateDevMigration0039,
  evaluateNilReceiverDatabase,
} from "../src/lib/deployment/migration-0039";
import { RECRUITING_TRANSFER_ROUTE } from "../src/lib/recruiting-transfer/contract";
import type { RecruitingTransferEvent } from "../src/lib/recruiting-transfer/contract";
import { deliverOutboxEvent, replayPendingEvents } from "../src/lib/recruiting-transfer/deliver";
import {
  applyNilReceiverSchema,
  asQueryable,
  openDevSql,
} from "../src/lib/recruiting-transfer/dev-database";
import {
  enqueueRecruitingChange,
  loadOutboxEvent,
  restoreSnapshotToPending,
  saveRecruitingSnapshot,
} from "../src/lib/recruiting-transfer/houze-outbox";
import type postgres from "postgres";

const NIL_CANDIDATE =
  process.env.NIL_ROSTER_CANDIDATE_DIR?.trim() || "/tmp/nil-roster-candidate";
const NIL_ROUTE_FILE = "api/integrations/athlete-houze/recruiting-events.ts";

const houzeUrl = process.env.DEV_MIGRATION_0039_DATABASE_URL?.trim() ?? "";
const nilUrl = process.env.NIL_ROSTER_TRANSFER_DEV_URL?.trim() ?? "";

function fail(message: string): never {
  throw new Error(message);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) fail(message);
}

function event(input: {
  athleteId: string;
  eventId: string;
  revision: number;
  changeKey: string;
  decision: "interested" | "pass" | "hold";
  programName: string;
}): RecruitingTransferEvent {
  return {
    schemaVersion: "1.0.0",
    eventId: input.eventId,
    idempotencyKey: `${input.eventId}:rev:${input.revision}`,
    eventType: "recruiting.change.recorded",
    sourceApp: "athlete_houze",
    sourceEnvironment: "development",
    houzeAthleteId: input.athleteId,
    externalAthleteId: "ledger-dev-user",
    changeKey: input.changeKey,
    sourceRevision: input.revision,
    occurredAt: "2026-09-30T18:00:00.000Z",
    recruitingChange: {
      kind: "shortlist_decision",
      decision: input.decision,
      programKey: input.changeKey,
      programName: input.programName,
    },
  };
}

async function insertAthlete(
  sql: postgres.Sql,
  athleteId: string,
  label: string,
): Promise<void> {
  const userId = randomUUID();
  await sql.unsafe(
    `INSERT INTO users (id, email, full_name) VALUES ($1, $2, $3)`,
    [userId, `${label}@example.invalid`, label],
  );
  await sql.unsafe(
    `INSERT INTO athletes (id, user_id, grad_year, display_name) VALUES ($1, $2, 2027, $3)`,
    [athleteId, userId, label],
  );
}

async function nilCurrent(sql: postgres.Sql, athleteId: string, changeKey: string) {
  const rows = await sql.unsafe<
    {
      source_revision: number;
      nil_record_id: string;
      event_id: string;
      authorized_summary: unknown;
      updated_at: string;
    }[]
  >(
    `SELECT source_revision, nil_record_id::text, event_id, authorized_summary, updated_at::text
     FROM athlete_houze_recruiting_current
     WHERE houze_athlete_id = $1 AND change_key = $2`,
    [athleteId, changeKey],
  );
  return rows[0] ?? null;
}

function redact(text: string): string {
  return text.replace(/postgres(?:ql)?:\/\/[^@\s]+@/gi, "postgresql://redacted@");
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("could not reserve a loopback port"));
        return;
      }
      const { port } = address;
      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

async function startNilApplicationReceiver(input: {
  secret: string;
  databaseUrl: string;
}): Promise<{ url: string; close: () => Promise<void>; sourceCommit: string }> {
  const routeFile = path.join(NIL_CANDIDATE, NIL_ROUTE_FILE);
  const viteBin = path.join(NIL_CANDIDATE, "node_modules/vite/bin/vite.js");
  if (!writeFileExists(routeFile) || !writeFileExists(viteBin)) {
    fail(
      `NIL Roster candidate is missing ${NIL_ROUTE_FILE} or vite at ${NIL_CANDIDATE}`,
    );
  }
  const source = spawnSync("git", ["rev-parse", "HEAD"], {
    cwd: NIL_CANDIDATE,
    encoding: "utf8",
  });
  if (source.status !== 0) fail("could not read the NIL Roster candidate SHA");
  const port = await freePort();
  const url = `http://127.0.0.1:${port}${RECRUITING_TRANSFER_ROUTE}`;
  let logs = "";
  const child: ChildProcess = spawn(
    process.execPath,
    [viteBin, "--host", "127.0.0.1", "--port", String(port), "--strictPort"],
    {
      cwd: NIL_CANDIDATE,
      env: {
        PATH: process.env.PATH ?? "",
        HOME: process.env.HOME ?? "",
        TMPDIR: process.env.TMPDIR ?? "/tmp",
        NODE_ENV: "development",
        NIL_ROSTER_RECRUITING_RECEIVER_MODE: "development",
        NIL_ROSTER_TRANSFER_DEV_URL: input.databaseUrl,
        NIL_ROSTER_RECRUITING_HMAC_SECRET: input.secret,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  child.stdout?.on("data", (chunk: Buffer) => {
    logs += chunk.toString("utf8");
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    logs += chunk.toString("utf8");
  });
  const close = () =>
    new Promise<void>((resolve) => {
      if (child.exitCode !== null || child.killed) {
        resolve();
        return;
      }
      child.once("exit", () => resolve());
      child.kill("SIGTERM");
      setTimeout(() => {
        if (child.exitCode === null) child.kill("SIGKILL");
      }, 2000);
    });
  const deadline = Date.now() + 60_000;
  let last = "not started";
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      fail(`NIL Vite receiver exited early\n${redact(logs)}`);
    }
    try {
      const response = await fetch(url, { method: "GET" });
      const marker = response.headers.get("x-ah-receiver");
      if (response.status === 405 && marker === "nil-roster-application") {
        return { url, close, sourceCommit: source.stdout.trim() };
      }
      last = `status ${response.status} marker ${marker ?? "missing"}`;
    } catch (error) {
      last = error instanceof Error ? error.message : "connect failed";
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  await close();
  fail(`NIL application receiver did not become ready (${last})\n${redact(logs)}`);
}

function writeFileExists(file: string): boolean {
  try {
    return Boolean(readFileSync(file, "utf8"));
  } catch {
    return false;
  }
}

async function inboxCount(sql: postgres.Sql, eventId: string): Promise<number> {
  const rows = await sql.unsafe<{ count: string }[]>(
    `SELECT count(*)::text AS count FROM athlete_houze_recruiting_inbox WHERE event_id = $1`,
    [eventId],
  );
  return Number(rows[0]?.count ?? "0");
}

async function main(): Promise<void> {
  const houzeGate = evaluateDevMigration0039({
    databaseUrl: houzeUrl,
    confirmation: process.env.DEV_MIGRATION_0039_CONFIRMATION,
  });
  if (!houzeGate.allowed || !houzeGate.target) {
    fail(houzeGate.reasons.join("; "));
  }
  const nilGate = evaluateNilReceiverDatabase({ databaseUrl: nilUrl });
  if (!nilGate.allowed || !nilGate.target) fail(nilGate.reasons.join("; "));

  const applied = spawnSync(
    "npx",
    ["tsx", "scripts/dev-apply-migration-0039.ts"],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        DEV_MIGRATION_0039_DATABASE_URL: houzeUrl,
        DEV_MIGRATION_0039_CONFIRMATION,
      },
      encoding: "utf8",
    },
  );
  if (applied.status !== 0) {
    fail(`0039 apply script failed\n${applied.stderr}`);
  }
  const migrationLine = applied.stdout
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("{"))
    .at(-1);
  if (!migrationLine) fail(`0039 apply script returned no JSON\n${applied.stderr}`);
  const migrationProof = JSON.parse(migrationLine) as {
    ok: boolean;
    journalUsedAsProof: boolean;
    writeProbeRolledBack: boolean;
    tables: string[];
  };
  assert(migrationProof.ok, "0039 script did not report ok");
  assert(migrationProof.journalUsedAsProof === false, "journal was used as proof");
  assert(migrationProof.writeProbeRolledBack, "write probe was not rolled back");

  const houze = openDevSql(houzeUrl);
  const nil = openDevSql(nilUrl);
  const secret = randomBytes(32).toString("hex");
  let closeServer: (() => Promise<void>) | null = null;
  try {
    const nilSchema = await applyNilReceiverSchema(nil);
    assert(nilSchema.writeProbeRolledBack, "NIL write probe was not rolled back");

    const athleteIds = [
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
      "33333333-3333-4333-8333-333333333333",
    ];
    await houze.unsafe(
      `DELETE FROM recruiting_transfer_outbox WHERE athlete_id = ANY($1::uuid[])`,
      [athleteIds],
    );
    await houze.unsafe(
      `DELETE FROM recruiting_transfer_snapshots WHERE athlete_id = ANY($1::uuid[])`,
      [athleteIds],
    );
    await houze.unsafe(`DELETE FROM athletes WHERE id = ANY($1::uuid[])`, [athleteIds]);
    await houze.unsafe(
      `DELETE FROM users WHERE email = ANY($1::text[])`,
      [["roundtrip@example.invalid", "lostack@example.invalid", "rollback@example.invalid"]],
    );
    await nil.unsafe(
      `DELETE FROM athlete_houze_recruiting_current WHERE houze_athlete_id = ANY($1::uuid[])`,
      [athleteIds],
    );
    await nil.unsafe(
      `DELETE FROM athlete_houze_recruiting_inbox WHERE houze_athlete_id = ANY($1::uuid[])`,
      [athleteIds],
    );

    const receiver = await startNilApplicationReceiver({
      secret,
      databaseUrl: nilUrl,
    });
    closeServer = receiver.close;
    assert(
      receiver.url.endsWith(RECRUITING_TRANSFER_ROUTE),
      "receiver URL is not the contract route",
    );
    assert(receiver.url.startsWith("http://127.0.0.1:"), "receiver is not loopback");

    const roundAthlete = "11111111-1111-4111-8111-111111111111";
    const lostAthlete = "22222222-2222-4222-8222-222222222222";
    const rollbackAthlete = "33333333-3333-4333-8333-333333333333";
    await insertAthlete(houze, roundAthlete, "roundtrip");
    await insertAthlete(houze, lostAthlete, "lostack");
    await insertAthlete(houze, rollbackAthlete, "rollback");

    const roundEvent = event({
      athleteId: roundAthlete,
      eventId: "houze-round-0001",
      revision: 1,
      changeKey: "shortlist:round-trip",
      decision: "interested",
      programName: "Example State",
    });
    await enqueueRecruitingChange(asQueryable(houze), roundEvent);
    const roundDelivery = await deliverOutboxEvent(asQueryable(houze), {
      eventId: roundEvent.eventId,
      targetUrl: receiver.url,
      secret,
    });
    assert(roundDelivery.delivered, "round trip was not acknowledged");
    const roundOutbox = await loadOutboxEvent(asQueryable(houze), roundEvent.eventId);
    const roundNil = await nilCurrent(nil, roundAthlete, roundEvent.changeKey);
    assert(roundOutbox?.status === "delivered", "Houze outbox is not delivered");
    assert(roundNil?.source_revision === 1, "NIL current revision is not 1");
    assert(
      JSON.stringify(roundOutbox?.authorized_summary) ===
        JSON.stringify(roundNil?.authorized_summary),
      "authorized summary was not stored back on Houze",
    );
    assert((await inboxCount(nil, roundEvent.eventId)) === 1, "round trip inbox count");

    const lostEvent = event({
      athleteId: lostAthlete,
      eventId: "houze-lost-0001",
      revision: 4,
      changeKey: "shortlist:lost-ack",
      decision: "hold",
      programName: "Example Tech",
    });
    await enqueueRecruitingChange(asQueryable(houze), lostEvent);
    const dropped = await deliverOutboxEvent(asQueryable(houze), {
      eventId: lostEvent.eventId,
      targetUrl: receiver.url,
      secret,
      dropAck: true,
    });
    assert(!dropped.delivered, "dropped acknowledgement was treated as delivered");
    const pending = await loadOutboxEvent(asQueryable(houze), lostEvent.eventId);
    const nilAfterDrop = await nilCurrent(nil, lostAthlete, lostEvent.changeKey);
    assert(pending?.status === "pending", "lost ack left the outbox delivered");
    assert(pending?.attempt_count === 1, "lost ack did not record the attempt");
    assert((await inboxCount(nil, lostEvent.eventId)) === 1, "lost ack did not commit");
    assert(nilAfterDrop?.source_revision === 4, "lost ack did not keep the NIL revision");

    const retried = await deliverOutboxEvent(asQueryable(houze), {
      eventId: lostEvent.eventId,
      targetUrl: receiver.url,
      secret,
    });
    assert(retried.delivered, "retry was not acknowledged");
    assert(retried.duplicate === true, "retry was not recognized as a duplicate");
    const delivered = await loadOutboxEvent(asQueryable(houze), lostEvent.eventId);
    const nilAfterRetry = await nilCurrent(nil, lostAthlete, lostEvent.changeKey);
    assert(delivered?.status === "delivered", "retry did not mark the outbox delivered");
    assert(delivered?.attempt_count === 2, "retry did not keep both attempts");
    assert((await inboxCount(nil, lostEvent.eventId)) === 1, "retry duplicated the NIL inbox row");
    assert(
      nilAfterRetry?.nil_record_id === nilAfterDrop?.nil_record_id,
      "retry changed the NIL record id",
    );
    assert(
      nilAfterRetry?.updated_at === nilAfterDrop?.updated_at,
      "retry changed the NIL current row",
    );
    assert(nilAfterRetry?.source_revision === 4, "retry changed the NIL revision");

    const older = event({
      athleteId: rollbackAthlete,
      eventId: "houze-older-0002",
      revision: 2,
      changeKey: "shortlist:rollback",
      decision: "pass",
      programName: "Example College",
    });
    const snapshot = await saveRecruitingSnapshot(asQueryable(houze), {
      athleteId: rollbackAthlete,
      label: "older-houze-snapshot",
      event: older,
    });
    const newerRecordId = randomUUID();
    const newerSummary = {
      changeKey: older.changeKey,
      sourceRevision: 9,
      kind: "shortlist_decision",
      decision: "interested",
      programKey: older.changeKey,
      programName: "Newer Program",
      headline: "Shortlist decision recorded for Newer Program",
      nilRecordId: newerRecordId,
    };
    await asQueryable(nil).unsafe(
      `INSERT INTO athlete_houze_recruiting_inbox (
         id, event_id, idempotency_key, houze_athlete_id, external_athlete_id,
         change_key, source_revision, payload, authorized_summary
       ) VALUES (
         $1, 'nil-newer-0009', 'nil-newer-0009:rev:9', $2, 'ledger-dev-user',
         $3, 9, $4::jsonb, $5::jsonb
       )`,
      [
        newerRecordId,
        rollbackAthlete,
        older.changeKey,
        { source: "disposable-newer-revision" },
        newerSummary,
      ],
    );
    await asQueryable(nil).unsafe(
      `INSERT INTO athlete_houze_recruiting_current (
         houze_athlete_id, change_key, event_id, source_revision, nil_record_id,
         authorized_summary
       ) VALUES ($1, $2, 'nil-newer-0009', 9, $3, $4::jsonb)`,
      [rollbackAthlete, older.changeKey, newerRecordId, newerSummary],
    );
    const beforeReplay = await nilCurrent(nil, rollbackAthlete, older.changeKey);
    const restored = await restoreSnapshotToPending(asQueryable(houze), snapshot.id);
    assert(restored.restored, "older snapshot was not restored to the outbox");
    const replay = await replayPendingEvents(asQueryable(houze), {
      targetUrl: receiver.url,
      secret,
    });
    const olderReplay = replay.find((item) => item.eventId === older.eventId);
    assert(olderReplay?.delivered, "older snapshot replay was not acknowledged");
    const afterReplay = await nilCurrent(nil, rollbackAthlete, older.changeKey);
    const olderOutbox = await loadOutboxEvent(asQueryable(houze), older.eventId);
    assert(afterReplay?.source_revision === 9, "replay overwrote the newer NIL revision");
    assert(
      afterReplay?.nil_record_id === beforeReplay?.nil_record_id,
      "replay changed the newer NIL record id",
    );
    assert(
      JSON.stringify(afterReplay?.authorized_summary) ===
        JSON.stringify(beforeReplay?.authorized_summary),
      "replay changed the newer NIL summary",
    );
    assert(
      afterReplay?.updated_at === beforeReplay?.updated_at,
      "replay changed the newer NIL updated_at",
    );
    assert((await inboxCount(nil, "nil-newer-0009")) === 1, "newer inbox row missing");
    assert((await inboxCount(nil, older.eventId)) === 1, "older replay was not stored");
    assert(olderOutbox?.status === "delivered", "replay did not mark the Houze outbox");
    assert(
      (olderOutbox?.authorized_summary as { sourceRevision?: number } | null)
        ?.sourceRevision === 9,
      "Houze did not receive the intact newer summary",
    );

    const evidence = {
      houze: {
        host: houzeGate.target.host,
        database: houzeGate.target.database,
        classification: houzeGate.target.classification,
      },
      nil: {
        host: nilGate.target.host,
        database: nilGate.target.database,
        classification: nilGate.target.classification,
      },
      route: RECRUITING_TRANSFER_ROUTE,
      receiverProcess: {
        startupCommand:
          "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port <port> --strictPort",
        workingDirectory: NIL_CANDIDATE,
        routeSource: NIL_ROUTE_FILE,
        databaseAdapter:
          "postgres.js invoking commit_athlete_houze_recruiting_event",
        sourceCommit: receiver.sourceCommit,
        applicationHandler: true,
        separateProofHandler: false,
      },
      migration0039: migrationProof,
      nilSchema,
      roundTrip: {
        houzeStatus: roundOutbox?.status,
        attemptCount: roundOutbox?.attempt_count,
        nilRevision: roundNil?.source_revision,
        nilRecordId: roundNil?.nil_record_id,
        summariesMatch:
          JSON.stringify(roundOutbox?.authorized_summary) ===
          JSON.stringify(roundNil?.authorized_summary),
        inboxCount: await inboxCount(nil, roundEvent.eventId),
      },
      lostAcknowledgement: {
        attempts: delivered?.attempt_count,
        houzeStatus: delivered?.status,
        duplicateOnRetry: retried.duplicate,
        inboxCount: await inboxCount(nil, lostEvent.eventId),
        nilRecordIdUnchanged:
          nilAfterRetry?.nil_record_id === nilAfterDrop?.nil_record_id,
        nilUpdatedAtUnchanged: nilAfterRetry?.updated_at === nilAfterDrop?.updated_at,
        nilRevision: nilAfterRetry?.source_revision,
      },
      rollback: {
        before: beforeReplay,
        after: afterReplay,
        newerIntact:
          afterReplay?.source_revision === 9 &&
          afterReplay.nil_record_id === beforeReplay?.nil_record_id &&
          afterReplay.updated_at === beforeReplay?.updated_at,
        olderInboxCount: await inboxCount(nil, older.eventId),
        houzeLearnedNewerRevision: (
          olderOutbox?.authorized_summary as { sourceRevision?: number } | null
        )?.sourceRevision,
      },
    };
    const evidenceDir = path.join("docs", "recruiting-transfer");
    mkdirSync(evidenceDir, { recursive: true });
    writeFileSync(
      path.join(evidenceDir, "ROUNDTRIP_EVIDENCE.json"),
      `${JSON.stringify(evidence, null, 2)}\n`,
    );
    console.log(JSON.stringify({ ok: true, evidence: "docs/recruiting-transfer/ROUNDTRIP_EVIDENCE.json" }));
  } finally {
    if (closeServer) await closeServer();
    await houze.end({ timeout: 5 });
    await nil.end({ timeout: 5 });
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "proof failed";
  console.error(`PROOF_FAIL: ${message}`);
  process.exit(1);
});
