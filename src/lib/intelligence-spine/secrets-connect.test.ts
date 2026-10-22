import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DbExecutor } from "@/db/client";

const upsertConsentedIdentity = vi.fn();
vi.mock("./identity", () => ({
  upsertConsentedIdentity: (...args: unknown[]) => upsertConsentedIdentity(...args),
  disconnectExternalIdentity: vi.fn(),
}));

import {
  completeSecretsConnect,
  createSecretsConnectIntent,
  SECRETS_PAIRING_CODE_RE,
} from "./secrets-connect";

const ATHLETE = "00000000-0000-4000-8000-000000000001";
const SECRETS_USER = "33333333-3333-4333-8333-333333333333";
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
          return { returning: () => {
            const intent = intents.find(row => !row.consumedAt);
            if (!intent) return Promise.resolve([]);
            intent.consumedAt = values.consumedAt as Date;
            updates.push(values);
            return Promise.resolve([{ id: intent.id }]);
          } };
        },
      }),
    }),
  } as unknown as DbExecutor;
  return { db, intents, updates };
}

describe("Secrets pairing", () => {
  beforeEach(() => {
    upsertConsentedIdentity.mockReset();
    upsertConsentedIdentity.mockResolvedValue({ ok: true, identityId: "identity-1", reconnected: false });
  });

  it("issues single-use AHSO codes stored only as a hash", async () => {
    const { db, intents } = fakeDb();
    const { code, expiresAt } = await createSecretsConnectIntent(db, {
      athleteId: ATHLETE,
      createdByUserId: "user-1",
      now: NOW,
    });
    expect(code).toMatch(SECRETS_PAIRING_CODE_RE);
    expect(new Date(expiresAt).getTime() - NOW.getTime()).toBe(15 * 60 * 1000);
    expect(intents).toHaveLength(1);
    expect(intents[0]!.sourceApp).toBe("secrets_to_athleticism");
    expect(intents[0]!.codeHash).not.toContain(code);
  });

  it("links the athlete named by the code, never one the sender supplies", async () => {
    const { db } = fakeDb();
    const { code } = await createSecretsConnectIntent(db, { athleteId: ATHLETE, createdByUserId: null, now: NOW });
    const result = await completeSecretsConnect(db, {
      connectCode: code.toLowerCase(),
      externalAthleteId: SECRETS_USER,
      backfillConsented: false,
      now: NOW,
    });
    expect(result).toEqual({ ok: true, athleteId: ATHLETE, identityId: "identity-1", reattachedCount: 0 });
    expect(upsertConsentedIdentity).toHaveBeenCalledWith(db, {
      athleteId: ATHLETE,
      sourceApp: "secrets_to_athleticism",
      externalAthleteId: SECRETS_USER,
      linkedBy: "secrets_connect",
      backfillConsented: false,
    });
  });

  it("consumes the code so it cannot be redeemed twice", async () => {
    const { db, intents, updates } = fakeDb();
    const { code } = await createSecretsConnectIntent(db, { athleteId: ATHLETE, createdByUserId: null, now: NOW });
    await completeSecretsConnect(db, {
      connectCode: code,
      externalAthleteId: SECRETS_USER,
      backfillConsented: false,
      now: NOW,
    });
    expect(updates[0]).toMatchObject({ consumedAt: NOW, consumedByExternalId: SECRETS_USER });
    intents[0]!.consumedAt = NOW;
    const again = await completeSecretsConnect(db, {
      connectCode: code,
      externalAthleteId: SECRETS_USER,
      backfillConsented: false,
      now: NOW,
    });
    expect(again).toEqual({ ok: false, errorCode: "CONNECT_CODE_INVALID" });
  });

  it("refuses a GameSpeed code and an expired Secrets code", async () => {
    const { db } = fakeDb();
    const { code } = await createSecretsConnectIntent(db, { athleteId: ATHLETE, createdByUserId: null, now: NOW });
    const base = { externalAthleteId: SECRETS_USER, backfillConsented: false, now: NOW };
    expect(await completeSecretsConnect(db, { ...base, connectCode: "AHGS-ABCD-EFGH" })).toEqual({
      ok: false,
      errorCode: "CONNECT_CODE_INVALID",
    });
    expect(
      await completeSecretsConnect(db, {
        ...base,
        connectCode: code,
        now: new Date(NOW.getTime() + 16 * 60 * 1000),
      }),
    ).toEqual({ ok: false, errorCode: "CONNECT_CODE_EXPIRED" });
    expect(upsertConsentedIdentity).not.toHaveBeenCalled();
  });
  it("allows only one concurrent redemption to reach identity linking", async () => {
    const { db } = fakeDb();
    const { code } = await createSecretsConnectIntent(db, { athleteId: ATHLETE, createdByUserId: null, now: NOW });
    const input = { connectCode: code, externalAthleteId: SECRETS_USER, backfillConsented: false, now: NOW };
    const results = await Promise.all([
      completeSecretsConnect(db, input),
      completeSecretsConnect(db, { ...input, externalAthleteId: "other-source-user" }),
    ]);
    expect(results.filter(result => result.ok)).toHaveLength(1);
    expect(upsertConsentedIdentity).toHaveBeenCalledTimes(1);
  });

  it("does not reopen a code after an uncertain database failure", async () => {
    const { db } = fakeDb();
    const { code } = await createSecretsConnectIntent(db, { athleteId: ATHLETE, createdByUserId: null, now: NOW });
    const input = { connectCode: code, externalAthleteId: SECRETS_USER, backfillConsented: false, now: NOW };
    upsertConsentedIdentity.mockRejectedValueOnce(new Error("database unavailable"));
    await expect(completeSecretsConnect(db, input)).rejects.toThrow("database unavailable");
    expect(await completeSecretsConnect(db, input)).toEqual({ ok: false, errorCode: "CONNECT_CODE_INVALID" });
    expect(upsertConsentedIdentity).toHaveBeenCalledTimes(1);
  });

});

