import { describe, expect, it } from "vitest";
import { CUSTOMER_SPORT_CODES } from "@/lib/athlete-houze/customer-sports";
import {
  CANDIDATE_UPGRADE_TAGS,
  UpgradeRefuseError,
  assertDisposableLocalTarget,
  classify0039,
  loadCandidateUpgradeFiles,
  planCandidateUpgrade,
  resolveUpgradeInvocation,
  type CandidateMigrationFile,
  type CandidateSchemaSnapshot,
} from "./candidate-schema-upgrade";

const FILES: CandidateMigrationFile[] = CANDIDATE_UPGRADE_TAGS.map((tag, index) => ({
  tag,
  hash: `hash-${tag}`,
  when: 1784000000039 + index,
  statements: [`select '${tag}'`],
}));

function snapshot(overrides: Partial<CandidateSchemaSnapshot> = {}): CandidateSchemaSnapshot {
  return {
    athletesTable: true,
    researchSavesTable: true,
    verificationRequestsTable: true,
    columns: new Set([
      "athletes.primary_sport",
      "college_universe_research_saves.athlete_id",
      "college_universe_verification_requests.athlete_id",
      "athlete_additional_sports.id",
      "athlete_additional_sports.athlete_id",
      "athlete_additional_sports.sport_code",
      "athlete_additional_sports.role_code",
      "athlete_additional_sports.created_at",
    ]),
    indexes: new Set([
      "college_universe_research_saves_athlete_inst_uidx",
      "college_universe_research_saves_legacy_owner_inst_uidx",
      "college_universe_research_saves_athlete_idx",
      "college_universe_verification_athlete_open_uidx",
      "college_universe_verification_legacy_open_uidx",
      "college_universe_verification_requests_athlete_idx",
      "athlete_additional_sports_athlete_sport_uidx",
      "athlete_additional_sports_athlete_idx",
    ]),
    constraints: new Set([
      "college_universe_research_saves_athlete_fk",
      "college_universe_verification_requests_athlete_fk",
      "athlete_additional_sports_athlete_fk",
      "athlete_additional_sports_code_chk",
    ]),
    primarySport: { nullable: true, columnDefault: null },
    additionalSportCheckCodes: [...CUSTOMER_SPORT_CODES],
    journal: FILES.map((file) => ({ hash: file.hash, createdAt: file.when })),
    ...overrides,
  };
}

function through0038(): CandidateSchemaSnapshot {
  return snapshot({
    columns: new Set(["athletes.primary_sport"]),
    indexes: new Set(["college_universe_research_saves_owner_inst_uidx"]),
    constraints: new Set(),
    primarySport: { nullable: false, columnDefault: "'football'::text" },
    additionalSportCheckCodes: null,
    journal: [{ hash: "old-0003", createdAt: 1782925598557 }],
  });
}

describe("candidate schema upgrade", () => {
  it("inspects by default and refuses a hosted target", () => {
    expect(resolveUpgradeInvocation([]).apply).toBe(false);
    expect(resolveUpgradeInvocation(["--inspect"]).apply).toBe(false);
    expect(resolveUpgradeInvocation(["--apply"]).apply).toBe(true);
    expect(() => resolveUpgradeInvocation(["--apply", "--inspect"])).toThrow(UpgradeRefuseError);
    expect(() => assertDisposableLocalTarget("/var/run/postgresql")).not.toThrow();
    expect(() => assertDisposableLocalTarget("ep-rough-shadow-adoal8x9.c-2.us-east-1.aws.neon.tech")).toThrow(
      /production or preview/,
    );
  });

  it("bootstraps a clean database and skips a finished one", () => {
    const clean = planCandidateUpgrade(
      snapshot({
        athletesTable: false,
        researchSavesTable: false,
        verificationRequestsTable: false,
        columns: new Set(),
        indexes: new Set(),
        constraints: new Set(),
        primarySport: null,
        additionalSportCheckCodes: null,
        journal: [],
      }),
      FILES,
    );
    expect(clean.action).toBe("bootstrap");

    const done = planCandidateUpgrade(snapshot(), FILES);
    expect(done.action).toBe("skip");
    expect(done.steps.every((step) => step.action === "skip")).toBe(true);
  });

  it("applies 0039–0042 after 0038 even when the journal uses a wall clock or an old hash", () => {
    const wall = planCandidateUpgrade(
      through0038(),
      FILES.map((file, index) =>
        index === 0
          ? file
          : file,
      ),
    );
    const stamped = through0038();
    stamped.journal = [{ hash: "0003-body", createdAt: Date.now() }];
    const wallPlan = planCandidateUpgrade(stamped, FILES);
    expect(wallPlan.action).toBe("apply");
    expect(wallPlan.wallClockStamp).toBe(true);
    expect(wallPlan.steps.map((step) => step.action)).toEqual(["apply", "apply", "apply", "apply"]);

    const oldHash = planCandidateUpgrade(through0038(), FILES);
    expect(oldHash.action).toBe("apply");
    expect(oldHash.steps.some((step) => step.tag.includes("0003"))).toBe(false);
    expect(wall.action).toBe("apply");
  });

  it("refuses a partial 0039 and an unknown database", () => {
    const partial = through0038();
    partial.columns = new Set([
      "athletes.primary_sport",
      "college_universe_research_saves.athlete_id",
    ]);
    const plan = planCandidateUpgrade(partial, FILES);
    expect(plan.action).toBe("refuse");
    expect(classify0039(partial)).toBe("partial");

    const unknown = planCandidateUpgrade(
      snapshot({
        journal: [],
        athletesTable: true,
      }),
      FILES,
    );
    expect(unknown.action).toBe("refuse");
  });

  it("does not stamp over a complete schema whose hash differs", () => {
    const plan = planCandidateUpgrade(
      snapshot({
        journal: [{ hash: "some-other-stamp", createdAt: 1_792_000_000_000 }],
      }),
      FILES,
    );
    expect(plan.action).toBe("skip");
    expect(plan.wallClockStamp).toBe(true);
    expect(plan.steps.every((step) => step.reason.includes("left unchanged") || step.action === "skip")).toBe(
      true,
    );
  });

  it("keeps the 0042 check aligned with the typed catalog", () => {
    const files = loadCandidateUpgradeFiles();
    const widen = files.find((file) => file.tag === "0042_additional_sport_catalog");
    expect(widen).toBeTruthy();
    const sql = widen?.statements.join("\n") ?? "";
    for (const code of CUSTOMER_SPORT_CODES) {
      expect(sql).toContain(`'${code}'`);
    }
    expect(sql).not.toMatch(/\bUPDATE\b/i);
    expect(sql).not.toMatch(/\bDELETE\b/i);
    expect(sql).not.toMatch(/\bTRUNCATE\b/i);
  });
});
