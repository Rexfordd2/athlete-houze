import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sqlExclusionAthleteId } from "./operator-athlete-search";

describe("operator athlete search exclusion", () => {
  it("keeps a UUID demo athlete out of the result set", () => {
    expect(sqlExclusionAthleteId("00000000-0000-4000-8000-000000000001")).toBe(
      "00000000-0000-4000-8000-000000000001",
    );
  });

  it("does not send a non-UUID demo id to the athletes.id column", () => {
    expect(sqlExclusionAthleteId("rex")).toBeNull();
    expect(sqlExclusionAthleteId("")).toBeNull();
    expect(sqlExclusionAthleteId(null)).toBeNull();
  });

  it("builds the name search without comparing athletes.id to the raw demo id", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/launch-fulfillment/store.ts"),
      "utf8",
    );
    expect(source).toContain("sqlExclusionAthleteId(DEMO_ATHLETE_ID)");
    expect(source).not.toMatch(/ne\(athletes\.id,\s*DEMO_ATHLETE_ID\)/);
  });
});
