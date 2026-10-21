import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DbExecutor } from "@/db/client";

const upsertConsentedIdentity = vi.fn();
vi.mock("./identity", () => ({
  upsertConsentedIdentity: (...args: unknown[]) => upsertConsentedIdentity(...args),
  disconnectExternalIdentity: vi.fn(),
}));

import {
  completeVantaConnect,
  createVantaConnectIntent,
  VANTA_PAIRING_CODE_RE,
} from "./vanta-connect";

const ATHLETE = "00000000-0000-4000-8000-000000000001";
const VANTA_USER = "33333333-3333-4333-8333-333333333333";
const NOW = new Date("2026-10-21T12:00:00Z");

type Intent = {
  id: string;
  athleteId: string;
  sourceApp: string;
  codeHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
  createdAt: Date;
};

/** Holds intents in memory and records every write the module makes. */
function fakeDb() {
  const intents: Intent[] = [];
  const updates: Record<string, unknown>[] = [];
  const db = {
    insert: () => ({
      values: (values: Omit<Intent, "id" | "consumedAt" | "createdAt">) => {
        intents.push({ ...values, id: `intent-${intents.length}`, consumedAt: null, createdAt: NOW });
        return Promise.resolve();
      },
    }),
    select: () => {
      const chain = {
        from: () => chain,
        where: () => chain,
        orderBy: () => chain,
        limit: () => Promise.resolve(intents.filter((row) => !row.consumedAt)),
      };
      return chain;
    },
    update: () => ({
      set: (values: Record<string, unknown>) => ({
        where: () => {
          updates.push(values);
          return Promise.resolve();
        },
      }),
    }),
  } as unknown as DbExecutor;
  return { db, intents, updates };
}

describe("Vanta pairing", () => {
  beforeEach(() => {
    upsertConsentedIdentity.mockReset();
    upsertConsentedIdentity.mockResolvedValue({ ok: true, identityId: "identity-1", reconnected: false });
  });

  it("issues single-use AHVA codes stored only as a hash", async () => {
    const { db, intents } = fakeDb();
    const { code, expiresAt } = await createVantaConnectIntent(db, {
      athleteId: ATHLETE,
      createdByUserId: "user-1",
      now: NOW,
    });
    expect(code).toMatch(VANTA_PAIRING_CODE_RE);
    expect(new Date(expiresAt).getTime() - NOW.getTime()).toBe(15 * 60 * 1000);
    expect(intents).toHaveLength(1);
    expect(intents[0]!.sourceApp).toBe("vanta");
    expect(intents[0]!.codeHash).not.toContain(code);
  });

  it("links the athlete named by the code, never one the sender supplies", async () => {
    const { db } = fakeDb();
    const { code } = await createVantaConnectIntent(db, { athleteId: ATHLETE, createdByUserId: null, now: NOW });
    const result = await completeVantaConnect(db, {
      connectCode: code.toLowerCase(),
      externalAthleteId: VANTA_USER,
      backfillConsented: false,
      now: NOW,
    });
    expect(result).toEqual({ ok: true, athleteId: ATHLETE, identityId: "identity-1", reattachedCount: 0 });
    expect(upsertConsentedIdentity).toHaveBeenCalledWith(db, {
      athleteId: ATHLETE,
      sourceApp: "vanta",
      externalAthleteId: VANTA_USER,
      linkedBy: "vanta_connect",
      backfillConsented: false,
    });
  });

  it("consumes the code so it cannot be redeemed twice", async () => {
    const { db, intents, updates } = fakeDb();
    const { code } = await createVantaConnectIntent(db, { athleteId: ATHLETE, createdByUserId: null, now: NOW });
    await completeVantaConnect(db, { connectCode: code, externalAthleteId: VANTA_USER, backfillConsented: false, now: NOW });
    expect(updates[0]).toMatchObject({ consumedAt: NOW, consumedByExternalId: VANTA_USER });
    intents[0]!.consumedAt = NOW;
    const again = await completeVantaConnect(db, {
      connectCode: code,
      externalAthleteId: VANTA_USER,
      backfillConsented: false,
      now: NOW,
    });
    expect(again).toEqual({ ok: false, errorCode: "CONNECT_CODE_INVALID" });
  });

  it("refuses malformed, unknown and expired codes without linking", async () => {
    const { db } = fakeDb();
    const { code } = await createVantaConnectIntent(db, { athleteId: ATHLETE, createdByUserId: null, now: NOW });
    const base = { externalAthleteId: VANTA_USER, backfillConsented: false, now: NOW };
    expect(await completeVantaConnect(db, { ...base, connectCode: "AHNR-ABCD-EFGH" })).toEqual({
      ok: false,
      errorCode: "CONNECT_CODE_INVALID",
    });
    expect(await completeVantaConnect(db, { ...base, connectCode: "AHVA-ABCD-EFGH" })).toEqual({
      ok: false,
      errorCode: "CONNECT_CODE_INVALID",
    });
    expect(
      await completeVantaConnect(db, {
        ...base,
        connectCode: code,
        now: new Date(NOW.getTime() + 16 * 60 * 1000),
      }),
    ).toEqual({ ok: false, errorCode: "CONNECT_CODE_EXPIRED" });
    expect(upsertConsentedIdentity).not.toHaveBeenCalled();
  });

  it("leaves the code unused when the Vanta id is already linked to another athlete", async () => {
    upsertConsentedIdentity.mockResolvedValue({ ok: false, reason: "athlete_id_mismatch" });
    const { db, updates } = fakeDb();
    const { code } = await createVantaConnectIntent(db, { athleteId: ATHLETE, createdByUserId: null, now: NOW });
    const result = await completeVantaConnect(db, {
      connectCode: code,
      externalAthleteId: VANTA_USER,
      backfillConsented: false,
      now: NOW,
    });
    expect(result).toEqual({ ok: false, errorCode: "IDENTITY_CONFLICT" });
    expect(updates).toEqual([]);
  });
});
