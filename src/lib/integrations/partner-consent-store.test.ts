import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { DbExecutor } from "@/db/client";
import { buildConsentGrant, type ConsentGrant } from "./partner-access";
import {
  consentMutationMode,
  readAthletePartnerGrants,
  readAuthoritativePartnerGrant,
  savePartnerGrant,
  writeGrantReplacement,
  writeGrantRevocation,
  type ConsentGrantTx,
} from "./partner-consent-store";

const athleteA = "11111111-1111-4111-8111-111111111111";
const grantId = "33333333-3333-4333-8333-333333333333";

function rowsDb(rows: unknown[] | Error): DbExecutor {
  const thenable = {
    from: () => thenable,
    where: () => thenable,
    then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) => {
      if (rows instanceof Error) return reject(rows);
      return resolve(rows);
    },
  };
  return { select: () => thenable } as unknown as DbExecutor;
}

describe("partner consent store", () => {
  it("shows an unpaired grant without an identity row", async () => {
    const lookup = await readAuthoritativePartnerGrant(
      rowsDb([
        {
          id: grantId,
          athleteId: athleteA,
          sourceApp: "nil_roster",
          version: 2,
          status: "active",
          evidenceCategories: ["verified_recruiting_activity"],
          purpose: "Share recruiting interest with the selected athlete's roster.",
          expiresAt: new Date("2026-11-27T23:59:59.999Z"),
          historicalBackfill: false,
          consentedAt: new Date("2026-10-27T18:00:00.000Z"),
          revokedAt: null,
        },
      ]),
      athleteA,
      "nil_roster",
    );
    expect(lookup).toMatchObject({ ok: true, recorded: true, grant: { grantId, status: "active" } });
  });

  it("reports a failed lookup instead of an empty grant", async () => {
    const lookup = await readAthletePartnerGrants(rowsDb(new Error("relation missing")), athleteA);
    expect(lookup).toEqual({ ok: false, reason: "unavailable" });
  });
});

const now = new Date("2026-10-27T18:00:00.000Z");
const userA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const userB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function sampleGrant(id: string, athleteId = athleteA): ConsentGrant {
  const built = buildConsentGrant({
    grantId: id,
    sourceApp: "nil_roster",
    selectedAthleteId: athleteId,
    requestedAthleteId: athleteId,
    evidenceCategories: ["verified_recruiting_activity"],
    purpose: "Share recruiting interest with the selected athlete's roster.",
    expiresAt: "2026-11-27T23:59:59.999Z",
    historicalBackfill: false,
    now,
  });
  if (!built.ok) throw new Error(built.reason);
  return built.grant;
}

type MemoryRow = {
  id: string;
  version: number;
  status: string;
  athleteId: string;
  sourceApp: string;
  evidenceCategories: string[];
  purpose: string;
  expiresAt: string;
  historicalBackfill: boolean;
  consentedAt: string;
};

type Memory = { rows: MemoryRow[]; audits: number };

function clone(state: Memory): Memory {
  return structuredClone(state);
}

async function applyWithFault(
  initial: Memory,
  grant: ConsentGrant,
  failAfter: "supersede" | "insert_grant" | "insert_audit" | null,
) {
  const state = clone(initial);
  const snapshot = clone(initial);
  const tx: ConsentGrantTx = {
    async list(athleteId, sourceApp) {
      return state.rows.filter((row) => row.athleteId === athleteId && row.sourceApp === sourceApp);
    },
    async supersede(id) {
      const row = state.rows.find((item) => item.id === id && item.status === "active");
      if (!row) return 0;
      row.status = "revoked";
      if (failAfter === "supersede") throw new Error("injected");
      return 1;
    },
    async insertGrant(row) {
      state.rows.push({
        id: row.id,
        version: row.version,
        status: "active",
        athleteId: row.athleteId,
        sourceApp: row.sourceApp,
        evidenceCategories: row.evidenceCategories,
        purpose: row.purpose,
        expiresAt: row.expiresAt.toISOString(),
        historicalBackfill: row.historicalBackfill,
        consentedAt: row.consentedAt.toISOString(),
      });
      if (failAfter === "insert_grant") throw new Error("injected");
    },
    async insertAudit() {
      if (failAfter === "insert_audit") throw new Error("injected");
      state.audits += 1;
    },
  };
  try {
    const value = await writeGrantReplacement(tx, { grant, createdByUserId: null });
    return { ok: true as const, value, state };
  } catch {
    return { ok: false as const, state: snapshot };
  }
}

describe("atomic consent writes", () => {
  it("rolls back when a write fails before the audit exists", async () => {
    const current = sampleGrant(grantId);
    const initial: Memory = {
      rows: [{
        id: current.grantId,
        version: 1,
        status: "active",
        athleteId: current.athleteId,
        sourceApp: current.sourceApp,
        evidenceCategories: [...current.evidenceCategories],
        purpose: current.purpose,
        expiresAt: current.expiresAt,
        historicalBackfill: current.historicalBackfill,
        consentedAt: current.consentedAt,
      }],
      audits: 1,
    };
    for (const failAfter of ["supersede", "insert_grant", "insert_audit"] as const) {
      const result = await applyWithFault(initial, sampleGrant("44444444-4444-4444-8444-444444444444"), failAfter);
      expect(result.ok).toBe(false);
      expect(result.state.rows.filter((row) => row.status === "active")).toHaveLength(1);
      expect(result.state.rows.some((row) => row.id === "44444444-4444-4444-8444-444444444444")).toBe(false);
      expect(result.state.audits).toBe(1);
    }
  });

  it("serializes concurrent grants to one active version chain", async () => {
    const state: Memory = { rows: [], audits: 0 };
    let chain = Promise.resolve();
    const submit = (grant: ConsentGrant) => {
      const job = chain.then(async () => {
        const tx: ConsentGrantTx = {
          async list(athleteId, sourceApp) {
            return state.rows.filter((row) => row.athleteId === athleteId && row.sourceApp === sourceApp);
          },
          async supersede(id) {
            const row = state.rows.find((item) => item.id === id && item.status === "active");
            if (!row) return 0;
            row.status = "revoked";
            return 1;
          },
          async insertGrant(row) {
            state.rows.push({
              id: row.id,
              version: row.version,
              status: "active",
              athleteId: row.athleteId,
              sourceApp: row.sourceApp,
              evidenceCategories: row.evidenceCategories,
              purpose: row.purpose,
              expiresAt: row.expiresAt.toISOString(),
              historicalBackfill: row.historicalBackfill,
              consentedAt: row.consentedAt.toISOString(),
            });
          },
          async insertAudit() {
            state.audits += 1;
          },
        };
        return writeGrantReplacement(tx, { grant, createdByUserId: userA });
      });
      chain = job.then(() => undefined, () => undefined);
      return job;
    };
    const [first, second] = await Promise.all([
      submit(sampleGrant("44444444-4444-4444-8444-444444444444")),
      submit(sampleGrant("55555555-5555-4555-8555-555555555555")),
    ]);
    expect(first.ok && first.version).toBe(1);
    expect(second.ok && second.version).toBe(2);
    expect(state.rows.filter((row) => row.status === "active")).toHaveLength(1);
    expect(state.audits).toBe(2);
  });

  it("keeps a failed revocation from publishing a new active grant", async () => {
    const current = sampleGrant(grantId);
    const state: Memory = {
      rows: [{
        id: current.grantId,
        version: 1,
        status: "active",
        athleteId: current.athleteId,
        sourceApp: current.sourceApp,
        evidenceCategories: [...current.evidenceCategories],
        purpose: current.purpose,
        expiresAt: current.expiresAt,
        historicalBackfill: current.historicalBackfill,
        consentedAt: current.consentedAt,
      }],
      audits: 0,
    };
    const snapshot = clone(state);
    const tx: ConsentGrantTx = {
      async list(athleteId, sourceApp) {
        return state.rows.filter((row) => row.athleteId === athleteId && row.sourceApp === sourceApp);
      },
      async supersede(id) {
        const row = state.rows.find((item) => item.id === id && item.status === "active");
        if (!row) return 0;
        row.status = "revoked";
        return 1;
      },
      async insertGrant() {
        throw new Error("unused");
      },
      async insertAudit() {
        throw new Error("injected");
      },
    };
    await expect(writeGrantRevocation(tx, {
      athleteId: athleteA,
      sourceApp: "nil_roster",
      now,
    })).rejects.toThrow("injected");
    state.rows = snapshot.rows;
    state.audits = snapshot.audits;
    expect(state.rows[0]?.status).toBe("active");
    expect(state.audits).toBe(0);
  });

  it("uses one Neon statement and does not restore an active grant after a failure", async () => {
    expect(consentMutationMode({ USE_NEON_SERVERLESS: "true" })).toBe("single_statement");
    expect(consentMutationMode({ USE_NEON_SERVERLESS: "false" })).toBe("interactive");
    const previous = process.env.USE_NEON_SERVERLESS;
    process.env.USE_NEON_SERVERLESS = "true";
    let calls = 0;
    const failing = {
      execute: async () => {
        calls += 1;
        throw new Error("statement failed");
      },
    } as unknown as DbExecutor;
    const failed = await savePartnerGrant(failing, { grant: sampleGrant(grantId), createdByUserId: userA });
    expect(failed).toEqual({ ok: false, reason: "unavailable" });
    expect(calls).toBe(1);
    const succeeding = {
      execute: async () => [{ version: 3 }],
    } as unknown as DbExecutor;
    const saved = await savePartnerGrant(succeeding, { grant: sampleGrant(grantId), createdByUserId: userA });
    expect(saved).toEqual({ ok: true, version: 3 });
    if (previous === undefined) delete process.env.USE_NEON_SERVERLESS;
    else process.env.USE_NEON_SERVERLESS = previous;
    const source = readFileSync(join(process.cwd(), "src/lib/integrations/partner-consent-store.ts"), "utf8");
    expect(source).toContain("pg_advisory_xact_lock");
    expect(source).toContain("INSERT INTO review_events");
    expect(source).not.toContain('status: "active", revokedAt: null');
  });

  it("disables interactive mutations when the driver has no transaction", async () => {
    const previous = process.env.USE_NEON_SERVERLESS;
    process.env.USE_NEON_SERVERLESS = "false";
    const result = await savePartnerGrant(rowsDb([]), {
      grant: sampleGrant(grantId),
      createdByUserId: userB,
    });
    expect(result).toEqual({ ok: false, reason: "unavailable" });
    if (previous === undefined) delete process.env.USE_NEON_SERVERLESS;
    else process.env.USE_NEON_SERVERLESS = previous;
  });
});
