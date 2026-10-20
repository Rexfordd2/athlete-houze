import { afterEach, describe, expect, it, vi } from "vitest";
import type { DbExecutor } from "@/db/client";
import { ingestAppReport } from "./ingest";
import { isLiveSourceDelivery } from "./connectivity";
import { classifyNilReportEnrollment } from "./nil-roster-connect";
import { vantaAssessmentFixture } from "./fixtures";
import {
  effectiveSourceEnvironment,
  receiverSourceEnvironment,
} from "./receiver-environment";

const ATHLETE = "00000000-0000-4000-8000-00000000ca11";

describe("receiverSourceEnvironment", () => {
  it("is production only when APP_ENV and the platform both say production", () => {
    expect(receiverSourceEnvironment({ APP_ENV: "production" })).toBe("production");
    expect(receiverSourceEnvironment({ APP_ENV: "production", VERCEL_ENV: "production" })).toBe(
      "production",
    );
    expect(receiverSourceEnvironment({ APP_ENV: "production", VERCEL_ENV: "preview" })).toBe(
      "preview",
    );
    expect(receiverSourceEnvironment({ VERCEL_ENV: "development", NODE_ENV: "production" })).toBe(
      "preview",
    );
  });

  it("maps every nonproduction APP_ENV to a nonproduction environment", () => {
    expect(receiverSourceEnvironment({ APP_ENV: "preview" })).toBe("preview");
    expect(receiverSourceEnvironment({ APP_ENV: "preview_readonly" })).toBe("preview");
    expect(receiverSourceEnvironment({ APP_ENV: "local" })).toBe("local");
    expect(receiverSourceEnvironment({ APP_ENV: "test" })).toBe("test");
    expect(receiverSourceEnvironment({ APP_ENV: "demo_writable" })).toBe("staging");
    expect(receiverSourceEnvironment({ NODE_ENV: "test" })).toBe("test");
    expect(receiverSourceEnvironment({})).toBe("local");
  });
});

describe("effectiveSourceEnvironment", () => {
  it("caps a production claim to a nonproduction receiver's environment", () => {
    expect(effectiveSourceEnvironment("production", "preview")).toEqual({
      stored: "preview",
      capped: true,
    });
    expect(effectiveSourceEnvironment("production", "local")).toEqual({
      stored: "local",
      capped: true,
    });
  });

  it("keeps the claim when it is not production or the receiver is production", () => {
    expect(effectiveSourceEnvironment("test", "preview")).toEqual({ stored: "test", capped: false });
    expect(effectiveSourceEnvironment("production", "production")).toEqual({
      stored: "production",
      capped: false,
    });
    expect(effectiveSourceEnvironment("preview", "production")).toEqual({
      stored: "preview",
      capped: false,
    });
  });
});

function capturingDb(): { db: DbExecutor; inserted: Record<string, unknown>[] } {
  const inserted: Record<string, unknown>[] = [];
  const queue: unknown[][] = [[], [{ id: "map-1", athleteId: ATHLETE, status: "linked" }]];
  let call = 0;
  const select = () => {
    const chain = {
      from: () => chain,
      where: () => chain,
      limit: () => Promise.resolve(queue[call++] ?? []),
      then: (resolve: (v: unknown) => unknown) => resolve(queue[call++] ?? []),
    };
    return chain;
  };
  const db = {
    select,
    insert: () => ({
      values: (values: Record<string, unknown>) => {
        if (Object.hasOwn(values, "rawBodyHash")) inserted.push(values);
        const rows = [{ id: "row-1", ...values }];
        return {
          onConflictDoNothing: () => ({ returning: () => Promise.resolve(rows) }),
          returning: () => Promise.resolve(rows),
          then: (resolve: (v: unknown) => unknown) => resolve(undefined),
        };
      },
    }),
    update: () => ({
      set: () => ({
        where: () => Promise.resolve(undefined),
        then: (resolve: (v: unknown) => unknown) => resolve(undefined),
      }),
    }),
  } as unknown as DbExecutor;
  return { db, inserted };
}

describe("ingest stores the receiver-capped environment", () => {
  afterEach(() => vi.unstubAllEnvs());

  async function ingestProductionClaim() {
    const fixture = vantaAssessmentFixture({ externalAthleteId: "vanta-canary-0001" });
    const body: Record<string, unknown> = { ...fixture, sourceEnvironment: "production" };
    delete body.athleteId;
    const rawBody = JSON.stringify(body);
    const { db, inserted } = capturingDb();
    const result = await ingestAppReport(db, { rawBody, parsedJson: JSON.parse(rawBody) });
    return { result, row: inserted[0]! };
  }

  it("on a Preview receiver, a production claim is stored as preview and is never live", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "preview");
    const { result, row } = await ingestProductionClaim();
    expect(result.status).toBe("accepted");
    expect(row.sourceEnvironment).toBe("preview");
    expect((row.provenance as Record<string, unknown>).claimedSourceEnvironment).toBe("production");
    expect(isLiveSourceDelivery(row as Parameters<typeof isLiveSourceDelivery>[0])).toBe(false);
    expect(
      classifyNilReportEnrollment({
        ...(row as { sourceEnvironment: string; externalAthleteId: string }),
        payload: {},
      }),
    ).toBe("canary");
  });

  it("on a production receiver, a production claim is stored as production", async () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("VERCEL_ENV", "production");
    const { row } = await ingestProductionClaim();
    expect(row.sourceEnvironment).toBe("production");
    expect((row.provenance as Record<string, unknown>).claimedSourceEnvironment).toBeUndefined();
  });
});
