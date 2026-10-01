import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NIL_CURRENT_STALE_GUARD } from "./nil-receiver";
import { RECRUITING_TRANSFER_ROUTE } from "./contract";

const PATCH = "integrations/nil-roster-reporter/ledger-patch";

describe("cross-repository recruiting transfer parity", () => {
  it("keeps the NIL Roster stale-revision guard and route in the ledger patch", () => {
    const receiver = readFileSync(
      `${PATCH}/api/_lib/athleteHouzeRecruitingReceiver.ts`,
      "utf8",
    );
    const sql = readFileSync(
      `${PATCH}/supabase/migrations/20260930_athlete_houze_recruiting_events.sql`,
      "utf8",
    );
    expect(receiver).toContain(NIL_CURRENT_STALE_GUARD);
    expect(receiver).toContain(RECRUITING_TRANSFER_ROUTE);
    expect(receiver).toContain("Recruiting receiver is not enabled");
    expect(sql).toContain("athlete_houze_recruiting_inbox");
    expect(sql).toContain("athlete_houze_recruiting_current");
    expect(sql).not.toMatch(/DROP\s+TABLE/i);
  });
});
