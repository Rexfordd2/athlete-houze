import { describe, expect, it } from "vitest";
import type { DbExecutor } from "@/db/client";
import {
  readAthletePartnerGrants,
  readAuthoritativePartnerGrant,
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
