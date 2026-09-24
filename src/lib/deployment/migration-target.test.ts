import { describe, expect, it } from "vitest";
import {
  PRODUCTION_MIGRATION_CONFIRMATION,
  classifyMigrationTarget,
  evaluateMigrationTarget,
  formatMigrationTarget,
  isPooledHost,
  neonEndpointId,
} from "./migration-target";
import { PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT } from "./preview-environment";

const PROD_POOLED =
  "postgresql://u:p@ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech/neondb";
const PROD_DIRECT =
  "postgresql://u:p@ep-rough-shadow-adoal8x9.c-2.us-east-1.aws.neon.tech/neondb";
const PREVIEW_DIRECT =
  "postgresql://u:p@ep-spring-base-atxgcqmq.c-9.us-east-1.aws.neon.tech/athlete_houze_football_beta_preview";
const PREVIEW_POOLED =
  "postgresql://u:p@ep-spring-base-atxgcqmq-pooler.c-9.us-east-1.aws.neon.tech/athlete_houze_football_beta_preview";

describe("neon endpoint identity", () => {
  it("reduces pooled and direct hosts to the same endpoint id", () => {
    const pooled = neonEndpointId(
      "ep-rough-shadow-adoal8x9-pooler.c-2.us-east-1.aws.neon.tech",
    );
    const direct = neonEndpointId(
      "ep-rough-shadow-adoal8x9.c-2.us-east-1.aws.neon.tech",
    );
    expect(pooled).toBe("ep-rough-shadow-adoal8x9");
    expect(direct).toBe("ep-rough-shadow-adoal8x9");
  });

  it("detects pooled hosts", () => {
    expect(isPooledHost("ep-x-pooler.c-2.us-east-1.aws.neon.tech")).toBe(true);
    expect(isPooledHost("ep-x.c-2.us-east-1.aws.neon.tech")).toBe(false);
  });
});

describe("classification", () => {
  it("classifies the production pooled host as production", () => {
    const target = classifyMigrationTarget(PROD_POOLED);
    expect(target?.classification).toBe("production");
    expect(target?.pooled).toBe(true);
    expect(target?.database).toBe("neondb");
  });

  it("classifies the production direct host as production too", () => {
    const target = classifyMigrationTarget(PROD_DIRECT);
    expect(target?.classification).toBe("production");
    expect(target?.pooled).toBe(false);
  });

  it("does not classify the preview endpoint as production", () => {
    expect(classifyMigrationTarget(PREVIEW_DIRECT)?.classification).toBe("preview");
  });

  it("classifies loopback as local", () => {
    expect(
      classifyMigrationTarget("postgresql://u:p@localhost:5432/app")?.classification,
    ).toBe("local");
  });

  it("returns null for an unparseable url", () => {
    expect(classifyMigrationTarget("not-a-url")).toBeNull();
  });
});

describe("db:migrate guard decisions", () => {
  it("refuses when DATABASE_URL is absent", () => {
    const decision = evaluateMigrationTarget({ databaseUrl: undefined });
    expect(decision.allowed).toBe(false);
    expect(decision.reasons.join(" ")).toContain("not set");
  });

  it("refuses the production pooled default from .env.local", () => {
    const decision = evaluateMigrationTarget({ databaseUrl: PROD_POOLED });
    expect(decision.allowed).toBe(false);
    expect(decision.reasons.join(" ")).toContain("pooled");
    expect(decision.reasons.join(" ")).toContain("production");
  });

  it("refuses production even on the direct host without confirmation", () => {
    const decision = evaluateMigrationTarget({ databaseUrl: PROD_DIRECT });
    expect(decision.allowed).toBe(false);
    expect(decision.reasons.join(" ")).toContain("prod-backup-and-migrate");
  });

  it("allows production direct only with the explicit confirmation", () => {
    const decision = evaluateMigrationTarget({
      databaseUrl: PROD_DIRECT,
      confirmation: PRODUCTION_MIGRATION_CONFIRMATION,
    });
    expect(decision.allowed).toBe(true);
  });

  it("still refuses production pooled even when confirmed", () => {
    const decision = evaluateMigrationTarget({
      databaseUrl: PROD_POOLED,
      confirmation: PRODUCTION_MIGRATION_CONFIRMATION,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reasons.join(" ")).toContain("pooled");
  });

  it("refuses a pooled preview host because schema changes need direct", () => {
    const decision = evaluateMigrationTarget({ databaseUrl: PREVIEW_POOLED });
    expect(decision.allowed).toBe(false);
    expect(decision.reasons.join(" ")).toContain("pooled");
  });

  it("allows the direct preview host with no confirmation needed", () => {
    const decision = evaluateMigrationTarget({ databaseUrl: PREVIEW_DIRECT });
    expect(decision.allowed).toBe(true);
    expect(decision.reasons).toEqual([]);
  });

  it("honours an operator-supplied production fingerprint", () => {
    const decision = evaluateMigrationTarget({
      databaseUrl: PREVIEW_DIRECT,
      productionHostFingerprint:
        "ep-spring-base-atxgcqmq.c-9.us-east-1.aws.neon.tech",
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reasons.join(" ")).toContain("production");
  });

  it("uses the shipped production fingerprint by default", () => {
    expect(PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT).toContain(
      "ep-rough-shadow-adoal8x9",
    );
  });
});

describe("operator output", () => {
  it("never renders credentials", () => {
    const target = classifyMigrationTarget(PROD_POOLED);
    const rendered = formatMigrationTarget(target!).join("\n");
    expect(rendered).not.toContain("u:p");
    expect(rendered).not.toContain("postgresql://");
    expect(rendered).toContain("pooled: YES");
    expect(rendered).toContain("classification: production");
  });
});
