import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { DbExecutor } from "@/db/client";
import {
  athleteSourceConnectIntents,
  appReports,
} from "@/db/schema";

const mocks = vi.hoisted(() => ({
  upsertConsentedIdentity: vi.fn(),
  disconnectExternalIdentity: vi.fn(),
}));

vi.mock("./identity", () => ({
  upsertConsentedIdentity: (...args: unknown[]) =>
    mocks.upsertConsentedIdentity(...args),
  disconnectExternalIdentity: (...args: unknown[]) =>
    mocks.disconnectExternalIdentity(...args),
}));

import { completeNilRosterConnect } from "./nil-roster-connect";

describe("NIL Roster one-use pairing race safety", () => {
  it("atomically allows only one source account to consume a code", async () => {
    mocks.upsertConsentedIdentity.mockReset();
    mocks.upsertConsentedIdentity.mockResolvedValue({
      ok: true,
      identityId: "identity-A",
    });
    const code = "AHNR-ABCD-2345";
    const athleteId = "11a4105a-7976-4fb2-bf72-868724fb45aa";
    const intent = {
      id: "22a4105a-7976-4fb2-bf72-868724fb45aa",
      athleteId,
      sourceApp: "nil_roster",
      codeHash: createHash("sha256")
        .update("nil-roster-connect:" + code)
        .digest("hex"),
      consumedAt: null,
      createdAt: new Date("2026-10-08T19:00:00Z"),
      expiresAt: new Date("2026-10-08T19:15:00Z"),
    };

    let redeemed = false;
    const update = vi.fn(() => ({
      set: vi.fn(() => ({
        where: vi.fn(() => ({
          returning: vi.fn(async () => {
            if (redeemed) return [];
            redeemed = true;
            return [{ id: intent.id }];
          }),
        })),
      })),
    }));
    const select = vi.fn(() => ({
      from: (table: unknown) => ({
        where: () =>
          table === athleteSourceConnectIntents
            ? {
                orderBy: () => ({ limit: async () => [intent] }),
              }
            : table === appReports
              ? Promise.resolve([])
              : Promise.reject(new Error("Unexpected table in test")),
      }),
    }));
    const db = { select, update } as unknown as DbExecutor;

    const now = new Date("2026-10-08T19:14:00Z");
    const [a, b] = await Promise.all([
      completeNilRosterConnect(db, {
        connectCode: code,
        externalAthleteId: "88a4105a-7976-4fb2-bf72-868724fb45aa",
        backfillConsented: false,
        now,
      }),
      completeNilRosterConnect(db, {
        connectCode: code,
        externalAthleteId: "99a4105a-7976-4fb2-bf72-868724fb45aa",
        backfillConsented: false,
        now,
      }),
    ]);

    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    const rejected = [a, b].find((result) => !result.ok);
    expect(rejected).toEqual({
      ok: false,
      errorCode: "CONNECT_CODE_USED",
    });
    expect(mocks.upsertConsentedIdentity).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(2);
    // Both attempts read the connect intent only. Without separate
    // backfill consent, historical source reports are never selected.
    expect(select).toHaveBeenCalledTimes(2);
  });

  it("denies at the exact exclusive expiry boundary", async () => {
    const code = "AHNR-ABCD-2345";
    const db = {
      select: () => ({
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: async () => [{
                id: "x",
                codeHash: createHash("sha256")
                  .update("nil-roster-connect:" + code)
                  .digest("hex"),
                expiresAt: new Date("2026-10-08T19:15:00Z"),
                consumedAt: null,
              }],
            }),
          }),
        }),
      }),
    } as unknown as DbExecutor;
    const result = await completeNilRosterConnect(db, {
      connectCode: code,
      externalAthleteId: "88a4105a-7976-4fb2-bf72-868724fb45aa",
      backfillConsented: false,
      now: new Date("2026-10-08T19:15:00Z"),
    });
    expect(result).toEqual({
      ok: false,
      errorCode: "CONNECT_CODE_EXPIRED",
    });
  });
});
