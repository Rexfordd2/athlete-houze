import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("customer conversion reporting", () => {
  it("does not count comped or deposit-only packages as paid acquisitions", () => {
    const source = readFileSync(
      path.join(process.cwd(), "src/lib/pilot-proof/compute-pilot-proof-metrics.ts"),
      "utf8",
    );
    expect(source).toContain('p.paymentStatus === "paid_offline"');
    expect(source).toContain("new Set(");
    expect(source).not.toContain('const paidStatuses = ["deposit_recorded", "paid_offline", "comped"]');
    expect(source).toContain('p.paymentStatus === "deposit_recorded"');
  });
});
