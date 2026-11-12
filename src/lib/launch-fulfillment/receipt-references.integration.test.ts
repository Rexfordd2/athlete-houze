/**
 * Receipt-reference uniqueness under concurrent writes, against a real
 * non-production Postgres. Each save runs on its own connection, standing in
 * for separate server instances, so the database lock decides the outcome.
 * Skips unless the database is asserted non-production.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { athletes, foundingAthletePackages, users } from "@/db/schema";
import {
  PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
  isClassifiedProductionDatabase,
  previewDatabaseAssertionAccepted,
} from "@/lib/deployment/preview-environment";

type Db = ReturnType<typeof drizzle<typeof schema>>;
const instance = vi.hoisted(() => ({ current: null as unknown }));
const scoped = vi.hoisted(() => ({ als: null as unknown }));

vi.mock("@/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db/client")>();
  return {
    ...actual,
    getDb: () =>
      ((scoped.als as AsyncLocalStorage<unknown> | null)?.getStore() ??
        instance.current ??
        actual.getDb()) as ReturnType<typeof actual.getDb>,
  };
});

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const databaseReady =
  previewDatabaseAssertionAccepted(process.env.PREVIEW_DATABASE_ASSERTION) &&
  Boolean(databaseUrl) &&
  !isClassifiedProductionDatabase(
    databaseUrl,
    process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT ??
      PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
  );

/** "interactive" is the Node driver; "http" is the Neon HTTP transaction Workers use. */
describe.skipIf(!databaseReady).each(["interactive", "http"] as const)(
  "Proof Sprint receipt references (postgres, %s transaction)",
  (mode) => {
    const previousDriver = process.env.USE_NEON_SERVERLESS;
    const clients: postgres.Sql[] = [];
    const als = new AsyncLocalStorage<Db>();
    const stamp = randomUUID().slice(0, 8);
    const userIds: string[] = [randomUUID(), randomUUID()];
    const athleteIds: string[] = [randomUUID(), randomUUID()];
    let base: Db;

    function connection(): Db {
      const client = postgres(databaseUrl, { prepare: false, max: 1 });
      clients.push(client);
      return drizzle(client, { schema });
    }

    async function store() {
      return import("./store");
    }

    async function withPayment(athleteId: string, reference: string, amountCents = 1_000) {
      const { getProofSprintCaseForAthlete } = await store();
      const { appendLedgerEntry } = await import("./lifecycle");
      const { buildPaymentEntry, normalizeReference } = await import("./payments");
      const current = await getProofSprintCaseForAthlete(athleteId);
      if (!current) throw new Error("case missing");
      const entry = buildPaymentEntry({
        id: randomUUID(),
        kind: "payment",
        draft: { amountCents, collectedOn: "2026-11-11", method: "cash", reference, note: null },
        recordedBy: "synthetic-operator",
      });
      return {
        current,
        entry,
        save: (db: Db) =>
          als.run(db, async () => {
            const { saveProofSprintCaseState } = await store();
            return saveProofSprintCaseState({
              packageId: current.packageId,
              state: appendLedgerEntry(current.state, entry),
              expectedUpdatedAt: current.updatedAt,
              claimReferences: [normalizeReference(reference)],
            });
          }),
      };
    }

    async function activeUses(reference: string): Promise<number> {
      const { listProofSprintCases } = await store();
      const { casePaymentSummary } = await import("./lifecycle");
      const cases = (await listProofSprintCases()).filter((row) => athleteIds.includes(row.athleteId));
      return cases
        .flatMap((row) => casePaymentSummary(row.state).activeEntries)
        .filter((entry) => entry.reference?.toUpperCase() === reference.toUpperCase()).length;
    }

    beforeAll(async () => {
      process.env.USE_NEON_SERVERLESS = mode === "http" ? "true" : "false";
      const { dbSupportsTransactions } = await import("@/db/client");
      expect(dbSupportsTransactions()).toBe(mode === "interactive");
      scoped.als = als;
      base = connection();
      instance.current = base;
      for (const [index, userId] of userIds.entries()) {
        await base.insert(users).values({
          id: userId,
          email: `receipt-race-${index}-${stamp}@synthetic.preview.athletehouze.test`,
          fullName: `Synthetic receipt race ${index}`,
          role: "athlete",
          clerkSubject: `synthetic-receipt-race-${index}-${stamp}`,
        });
        await base.insert(athletes).values({
          id: athleteIds[index],
          userId,
          primarySport: "football",
          positionCode: "WR",
          gradYear: 2027,
          displayName: `Synthetic Receipt Race ${index} ${stamp}`,
          classification: "adult",
        });
      }
      const { openProofSprintCase } = await store();
      for (const athleteId of athleteIds) {
        const opened = await openProofSprintCase({
          athleteId,
          accessPath: "commercial_reservation",
          openedBy: "synthetic-operator",
          accessNote: "Synthetic concurrency case",
        });
        expect(opened?.created).toBe(true);
      }
    });

    afterAll(async () => {
      if (base) {
        await base.delete(foundingAthletePackages).where(inArray(foundingAthletePackages.athleteId, athleteIds));
        await base.delete(athletes).where(inArray(athletes.id, athleteIds));
        await base.delete(users).where(inArray(users.id, userIds));
      }
      instance.current = null;
      scoped.als = null;
      if (previousDriver === undefined) delete process.env.USE_NEON_SERVERLESS;
      else process.env.USE_NEON_SERVERLESS = previousDriver;
      await Promise.all(clients.map((client) => client.end({ timeout: 5 })));
    });

    it("commits a reference on exactly one case when two cases submit it at once", async () => {
      const { ProofSprintReceiptReferenceError } = await store();
      for (let round = 0; round < 5; round += 1) {
        const reference = `RACE-${stamp}-${round}`.toUpperCase();
        const [first, second] = await Promise.all([
          withPayment(athleteIds[0], reference),
          withPayment(athleteIds[1], reference),
        ]);
        const outcomes = await Promise.allSettled([first.save(connection()), second.save(connection())]);
        const won = outcomes.filter((outcome) => outcome.status === "fulfilled");
        const lost = outcomes.filter((outcome) => outcome.status === "rejected");
        expect(won, `round ${round}`).toHaveLength(1);
        expect(lost, `round ${round}`).toHaveLength(1);
        expect((lost[0] as PromiseRejectedResult).reason).toBeInstanceOf(ProofSprintReceiptReferenceError);
        expect(await activeUses(reference)).toBe(1);
      }
    });

    it("refuses a reference already active on another case, matching case and spacing", async () => {
      const { ProofSprintReceiptReferenceError } = await store();
      const reference = `KEEP-${stamp}`.toUpperCase();
      await (await withPayment(athleteIds[0], reference)).save(connection());
      const retry = await withPayment(athleteIds[1], `  keep-${stamp}  `);
      await expect(retry.save(connection())).rejects.toBeInstanceOf(ProofSprintReceiptReferenceError);
      expect(await activeUses(reference)).toBe(1);
    });

    it("frees a reference once its entry is voided on the other case", async () => {
      const { getProofSprintCaseForAthlete, saveProofSprintCaseState } = await store();
      const { appendLedgerEntry } = await import("./lifecycle");
      const { buildVoidEntry } = await import("./payments");
      const reference = `VOID-${stamp}`.toUpperCase();
      const first = await withPayment(athleteIds[0], reference);
      await first.save(connection());
      const current = await getProofSprintCaseForAthlete(athleteIds[0]);
      await saveProofSprintCaseState({
        packageId: current!.packageId,
        state: appendLedgerEntry(
          current!.state,
          buildVoidEntry({ id: randomUUID(), entryId: first.entry.id, reason: "Entered on the wrong case", recordedBy: "synthetic-operator" }),
        ),
        expectedUpdatedAt: current!.updatedAt,
      });
      await expect((await withPayment(athleteIds[1], reference)).save(connection())).resolves.not.toBeNull();
      expect(await activeUses(reference)).toBe(1);
    });

    it("refuses the second of two simultaneous writes to the same case", async () => {
      const { ProofSprintCaseConflictError } = await store();
      const [one, two] = await Promise.all([
        withPayment(athleteIds[1], `SAME-A-${stamp}`),
        withPayment(athleteIds[1], `SAME-B-${stamp}`),
      ]);
      expect(one.current.updatedAt).toBe(two.current.updatedAt);
      const outcomes = await Promise.allSettled([one.save(connection()), two.save(connection())]);
      expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1);
      const lost = outcomes.find((outcome) => outcome.status === "rejected") as PromiseRejectedResult;
      expect(lost.reason).toBeInstanceOf(ProofSprintCaseConflictError);
      const [row] = await base
        .select({ metadata: foundingAthletePackages.metadata })
        .from(foundingAthletePackages)
        .where(eq(foundingAthletePackages.athleteId, athleteIds[1]));
      const payments = (row.metadata as { launchFulfillment: { payments: Array<{ reference: string }> } })
        .launchFulfillment.payments.map((entry) => entry.reference);
      expect(payments.filter((ref) => ref.startsWith("SAME-"))).toHaveLength(1);
    });
  },
);
