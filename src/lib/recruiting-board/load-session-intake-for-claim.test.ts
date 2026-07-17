import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("loadSessionIntakeForClaim", () => {
  it("uses a narrow Workers SELECT without package columns", () => {
    const source = readFileSync(
      path.join(
        process.cwd(),
        "src/lib/recruiting-board/load-session-intake-for-claim.ts",
      ),
      "utf8",
    );
    expect(source).toContain("select id, intake_snapshot_json");
    expect(source).not.toMatch(
      /select\s+\*\s+from\s+recruiting_board_sessions/i,
    );
    expect(source).not.toContain("package_summary_json");
  });
});
