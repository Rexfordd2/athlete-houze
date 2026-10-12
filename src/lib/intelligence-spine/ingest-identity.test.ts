import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { DbExecutor } from "@/db/client";
import { ingestAppReport } from "./ingest";
import { resolveAthleteIdentity } from "./identity";
import { vantaAssessmentFixture, nilProfileFixture } from "./fixtures";

/**
 * Unit-level coverage of the ingest decision logic (idempotency, identity
 * resolution, conflict handling, isolation) using a scripted executor.
 *
 * This proves the receiver's decisions, not a production integration. A real
 * dual-source canary still requires the Vanta and NIL Roster senders.
 *
 * All identifiers are synthetic placeholders.
 */

const CANARY_ATHLETE = "00000000-0000-4000-8000-00000000ca11";
const OTHER_ATHLETE = "00000000-0000-4000-8000-00000000beef";
const VANTA_EXTERNAL_ID = "vanta-canary-0001";
const NIL_EXTERNAL_ID = "nil-canary-0001";

interface Recorded {
  inserts: { table: unknown; values: Record<string, unknown> }[];
  updates: Record<string, unknown>[];
}

/**
 * Returns rows from a scripted queue in call order and records every write.
 * Conditions are not evaluated; each test scripts the reads it expects.
 */
function scriptedDb(selectQueue: unknown[][]): {
  db: DbExecutor;
  recorded: Recorded;
} {
  const recorded: Recorded = { inserts: [], updates: [] };
  let selectCall = 0;

  const nextRows = () => selectQueue[selectCall++] ?? [];

  const selectChain = () => {
    const thenable = {
      from: () => thenable,
      where: () => thenable,
      limit: () => Promise.resolve(nextRows()),
      then: (resolve: (v: unknown) => unknown) => resolve(nextRows()),
    };
    return thenable;
  };

  const db = {
    select: () => selectChain(),
    insert: (table: unknown) => ({
      values: (values: Record<string, unknown>) => {
        recorded.inserts.push({ table, values });
        const result = {
          onConflictDoNothing: () => ({
            returning: () =>
              Promise.resolve([{ id: "row-1", ...values }]),
          }),
          returning: () => Promise.resolve([{ id: "row-1", ...values }]),
          then: (resolve: (v: unknown) => unknown) => resolve(undefined),
        };
        return result;
      },
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        recorded.updates.push(values);
        return {
          where: () => Promise.resolve(undefined),
          then: (resolve: (v: unknown) => unknown) => resolve(undefined),
        };
      },
    }),
  } as unknown as DbExecutor;

  return { db, recorded };
}

function reportBody(input: Record<string, unknown>) {
  const rawBody = JSON.stringify(input);
  return { rawBody, parsedJson: JSON.parse(rawBody) as unknown };
}

describe("ingest idempotency", () => {
  it("returns duplicated without inserting a second report row", async () => {
    const fixture = vantaAssessmentFixture({
      externalAthleteId: VANTA_EXTERNAL_ID,
    });
    const existing = [
      {
        id: "existing-report",
        athleteId: CANARY_ATHLETE,
        identityStatus: "linked",
        eventId: fixture.eventId,
      },
    ];
    const { db, recorded } = scriptedDb([existing]);

    const result = await ingestAppReport(db, reportBody(fixture));

    expect(result.status).toBe("duplicated");
    if (result.status !== "rejected") {
      expect(result.duplicate).toBe(true);
      expect(result.reportId).toBe("existing-report");
      expect(result.athleteId).toBe(CANARY_ATHLETE);
    }
    // Only the audit row is written; no new app_reports insert.
    const reportInserts = recorded.inserts.filter((i) =>
      Object.hasOwn(i.values, "rawBodyHash"),
    );
    expect(reportInserts).toHaveLength(0);
  });

  it("stores a first delivery exactly once with its idempotency key", async () => {
    const fixture = nilProfileFixture({
      externalAthleteId: NIL_EXTERNAL_ID,
      athleteId: CANARY_ATHLETE,
    });
    const { db, recorded } = scriptedDb([
      [], // no existing report
      [
        {
          id: "map-1",
          athleteId: CANARY_ATHLETE,
          status: "linked",
          consentedAt: new Date("2026-09-01T00:00:00.000Z"),
        },
      ], // consented mapping
    ]);

    const result = await ingestAppReport(db, reportBody(fixture));

    expect(result.status).toBe("accepted");
    const reportInserts = recorded.inserts.filter((i) =>
      Object.hasOwn(i.values, "rawBodyHash"),
    );
    expect(reportInserts).toHaveLength(1);
    expect(reportInserts[0]!.values.idempotencyKey).toBe(
      fixture.idempotencyKey,
    );
    expect(reportInserts[0]!.values.athleteId).toBe(CANARY_ATHLETE);
  });
});

describe("identity resolution", () => {
  it("links a known external id to the canonical athlete", async () => {
    const { db } = scriptedDb([
      [
        {
          id: "map-1",
          athleteId: CANARY_ATHLETE,
          status: "linked",
          consentedAt: new Date("2026-09-01T00:00:00.000Z"),
        },
      ],
    ]);

    const resolution = await resolveAthleteIdentity(db, {
      sourceApp: "vanta",
      externalAthleteId: VANTA_EXTERNAL_ID,
    });

    expect(resolution.status).toBe("linked");
    expect(resolution.athleteId).toBe(CANARY_ATHLETE);
  });

  it("leaves an unmapped external id unresolved rather than guessing", async () => {
    const { db, recorded } = scriptedDb([[]]);

    const resolution = await resolveAthleteIdentity(db, {
      sourceApp: "vanta",
      externalAthleteId: "vanta-unknown-9999",
    });

    expect(resolution.status).toBe("unresolved");
    expect(resolution.athleteId).toBeNull();
    // Must not invent a mapping.
    expect(recorded.inserts).toHaveLength(0);
  });

  it("flags a conflict when the payload claims a different athlete", async () => {
    const { db, recorded } = scriptedDb([
      [{ id: "map-1", athleteId: CANARY_ATHLETE, status: "linked" }],
    ]);

    const resolution = await resolveAthleteIdentity(db, {
      sourceApp: "vanta",
      externalAthleteId: VANTA_EXTERNAL_ID,
      claimedAthleteId: OTHER_ATHLETE,
    });

    expect(resolution.status).toBe("conflict");
    expect(resolution.athleteId).toBeNull();
    // The mapping is moved into conflict for operator review.
    expect(recorded.updates[0]?.status).toBe("conflict");
  });

  it("refuses to resolve a mapping already in review or conflict", async () => {
    for (const status of ["conflict", "review"]) {
      const { db } = scriptedDb([
        [{ id: "map-1", athleteId: CANARY_ATHLETE, status }],
      ]);
      const resolution = await resolveAthleteIdentity(db, {
        sourceApp: "vanta",
        externalAthleteId: VANTA_EXTERNAL_ID,
      });
      expect(resolution.status).toBe("conflict");
      expect(resolution.athleteId).toBeNull();
    }
  });

  it("rejects a claimed athlete id that does not exist", async () => {
    const { db } = scriptedDb([
      [], // no mapping
      [], // athlete lookup misses
    ]);

    const resolution = await resolveAthleteIdentity(db, {
      sourceApp: "nil_roster",
      externalAthleteId: NIL_EXTERNAL_ID,
      claimedAthleteId: "00000000-0000-4000-8000-0000deadbeef",
    });

    expect(resolution.status).toBe("conflict");
    if (resolution.status === "conflict") {
      expect(resolution.reason).toBe("unknown_athlete_id");
    }
  });

  it("does not link a mapping that has no consent timestamp", async () => {
    const { db, recorded } = scriptedDb([
      [{ id: "map-1", athleteId: CANARY_ATHLETE, status: "linked", consentedAt: null }],
    ]);

    const resolution = await resolveAthleteIdentity(db, {
      sourceApp: "vanta",
      externalAthleteId: VANTA_EXTERNAL_ID,
    });

    expect(resolution.status).toBe("unresolved");
    if (resolution.status === "unresolved") {
      expect(resolution.reason).toBe("no_consent");
    }
    expect(resolution.athleteId).toBeNull();
    expect(recorded.inserts).toHaveLength(0);
  });

  it("does not link a revoked consent mapping", async () => {
    const { db } = scriptedDb([
      [
        {
          id: "map-1",
          athleteId: CANARY_ATHLETE,
          status: "revoked",
          consentedAt: new Date("2026-09-01T00:00:00.000Z"),
        },
      ],
    ]);

    const resolution = await resolveAthleteIdentity(db, {
      sourceApp: "gamespeed",
      externalAthleteId: "gamespeed-user-1",
    });

    expect(resolution.status).toBe("unresolved");
    if (resolution.status === "unresolved") {
      expect(resolution.reason).toBe("disconnected");
    }
    expect(resolution.athleteId).toBeNull();
  });

  it("does not auto-link when a report claims a known Houze athlete id", async () => {
    const { db, recorded } = scriptedDb([
      [], // no mapping
      [{ id: CANARY_ATHLETE }], // claimed athlete exists
    ]);

    const resolution = await resolveAthleteIdentity(db, {
      sourceApp: "gamespeed",
      externalAthleteId: "gamespeed-user-unbound",
      claimedAthleteId: CANARY_ATHLETE,
    });

    expect(resolution.status).toBe("unresolved");
    expect(resolution.athleteId).toBeNull();
    expect(recorded.inserts).toHaveLength(0);
  });

  it("never merges identities using athlete names", () => {
    const source = readFileSync(
      join(process.cwd(), "src/lib/intelligence-spine/identity.ts"),
      "utf8",
    );
    // Resolution keys off sourceApp + externalAthleteId only.
    expect(source).toContain("externalAthleteId");
    expect(source).not.toMatch(/\bfullName\b|\bathleteName\b|\bfirstName\b/);
    expect(source).toContain("Never merges by name alone");
    expect(source).toContain("Never auto-links from a claimed Houze athleteId");
    expect(source).not.toContain("autoLinked");
  });
});

describe("ingest isolation", () => {
  it("does not attach an athlete id to an unresolved report", async () => {
    const fixture = vantaAssessmentFixture({
      externalAthleteId: "vanta-unmapped-0002",
    });
    delete (fixture as { athleteId?: unknown }).athleteId;

    const { db, recorded } = scriptedDb([[], []]);

    const result = await ingestAppReport(db, reportBody(fixture));

    expect(result.status).toBe("unresolved");
    const reportInsert = recorded.inserts.find((i) =>
      Object.hasOwn(i.values, "rawBodyHash"),
    );
    expect(reportInsert!.values.athleteId).toBeNull();
    expect(reportInsert!.values.processingStatus).toBe("identity_unresolved");
  });

  it("does not attach an athlete id to a conflicting report", async () => {
    const fixture = vantaAssessmentFixture({
      externalAthleteId: VANTA_EXTERNAL_ID,
      athleteId: OTHER_ATHLETE,
    });
    const { db, recorded } = scriptedDb([
      [], // no existing report
      [{ id: "map-1", athleteId: CANARY_ATHLETE, status: "linked" }],
    ]);

    const result = await ingestAppReport(db, reportBody(fixture));

    expect(result.status).toBe("conflict");
    const reportInsert = recorded.inserts.find((i) =>
      Object.hasOwn(i.values, "rawBodyHash"),
    );
    expect(reportInsert!.values.athleteId).toBeNull();
    expect(reportInsert!.values.processingStatus).toBe("identity_conflict");
  });
});
