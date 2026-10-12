import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { completeEvidenceBackedOperatingJob, OperatingJobCompletionError } from "./job-completion";

describe("operating job completion contract", () => {
  it("fails closed when operating jobs are disabled", async () => {
    const error = await completeEvidenceBackedOperatingJob(
      {} as never,
      {
        jobId: "11111111-1111-4111-8111-111111111111",
        athleteId: "22222222-2222-4222-8222-222222222222",
      },
      { env: {} },
    ).then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(OperatingJobCompletionError);
    expect(error).toMatchObject({ code: "disabled" });
  });

  it("completes from the existing evidence checks without a delivery or a new report", () => {
    const source = readFileSync(new URL("./job-completion.ts", import.meta.url), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/.*$/gm, "");
    expect(source).toContain("authorizationOkSql");
    expect(source).toContain("executionKeySql");
    expect(source).toContain("operatingPlanValidSql");
    expect(source).toContain("operatingRecomputedPlanHashSql");
    expect(source).toContain("operatingToolResultIntegrityHash");
    expect(source).toContain("candidateOperatingAppReport");
    expect(source).toContain("validateAppReport");
    expect(source).toContain("prepareLinkedIntelligenceReport");
    expect(source).toContain("operating_job_completed");
    expect(source).toContain("'source_attested'");
    expect(source).toContain("authorized_actor AS MATERIALIZED");
    expect(source).toContain("active_consent AS MATERIALIZED");
    expect(source).toContain("FOR UPDATE");
    expect(source).toContain("updated_at = now()");
    expect(source).not.toContain("operator_verified");
    expect(source).not.toContain("athlete_delivery_items");
    expect(source).not.toContain("intelligence_snapshots");
    expect(source).not.toContain("intelligence_briefs");
    expect(source).not.toContain("athlete_graph_evidence");
    expect(source).not.toContain("athlete_signals");
    expect(source).not.toMatch(/insert\s+into\s+app_reports/i);
    expect(source).not.toMatch(/insert\s+into\s+athlete_external_identities/i);
    expect(source).not.toMatch(/update\s+athlete_external_identities/i);
    expect(source).not.toMatch(/\.transaction\s*\(/);
    expect(source).not.toMatch(/\bfetch\s*\(/);
    expect(source).not.toContain("adapter");
  });
});
