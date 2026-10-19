import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { REVIEWED_SAMPLE_INSTITUTIONS } from "./fixtures/reviewed-official-sample";

type SnapshotProgram = { programName: string; ipedsUnitid: string | null; state: string };

function normalized(name: string): string {
  return name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}

const snapshot = JSON.parse(
  readFileSync(
    path.join(__dirname, "fixtures/college-football-programs-2026-09-03.json"),
    "utf8",
  ),
) as { programs: SnapshotProgram[] };

describe("reviewed official sample institution identity", () => {
  it("gives every IPEDS unit id to exactly one institution", () => {
    const byUnitid = new Map<string, string[]>();
    for (const row of REVIEWED_SAMPLE_INSTITUTIONS) {
      if (!row.ipedsUnitid) continue;
      byUnitid.set(row.ipedsUnitid, [...(byUnitid.get(row.ipedsUnitid) ?? []), row.officialName]);
    }
    expect([...byUnitid.entries()].filter(([, names]) => names.length > 1)).toEqual([]);
  });

  it("agrees with the NCAA football snapshot on each shared school's IPEDS unit id", () => {
    const snapshotByName = new Map(
      snapshot.programs
        .filter((row) => row.ipedsUnitid)
        .map((row) => [`${normalized(row.programName)}|${row.state}`, row.ipedsUnitid!]),
    );
    const mismatches = REVIEWED_SAMPLE_INSTITUTIONS.flatMap((row) => {
      const expected = snapshotByName.get(`${normalized(row.officialName)}|${row.state}`);
      return expected && row.ipedsUnitid && expected !== row.ipedsUnitid
        ? [`${row.officialName}: ${row.ipedsUnitid} (snapshot ${expected})`]
        : [];
    });
    expect(mismatches).toEqual([]);
    const concord = REVIEWED_SAMPLE_INSTITUTIONS.find((row) => row.officialName === "Concord University");
    expect(concord?.ipedsUnitid).toBe("237330");
  });
});
