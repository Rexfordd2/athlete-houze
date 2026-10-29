import { describe, expect, it } from "vitest";
import { CUSTOMER_SPORT_CODES } from "@/lib/athlete-houze/customer-sports";
import {
  CANDIDATE_UPGRADE_TAGS,
  WALL_CLOCK_CREATED_AT,
  type CandidateMigrationFile,
  type CandidateSchemaSnapshot,
} from "./candidate-schema-upgrade";
import { assessP3QaUpgrade } from "./p3-qa-upgrade";
import {
  EXPECTED_PRODUCTION_ATHLETES,
  EXPECTED_PRODUCTION_JOURNAL_ROWS,
  EXPECTED_PRODUCTION_USERS,
  PRODUCTION_BRANCH_ID,
  PRODUCTION_DIRECT_HOST,
  PRODUCTION_POOLED_HOST,
  PRODUCTION_PRESERVING_AUTHORIZATION,
  PRODUCTION_PROJECT_ID,
  PRODUCTION_REHEARSAL_ASSERTION,
  applyPopulatedUpgrade,
  assessPopulatedUpgrade,
  buildDataPreservingRollback,
  AUTHORIZED_REHEARSAL_BRANCH_ID,
  AUTHORIZED_REHEARSAL_ENDPOINT_ID,
  decideProductionPreservingAccess,
  hashIdentityList,
  journalStampForFile,
  type ProductionPopulation,
} from "./production-preserving-upgrade";

const FILES: CandidateMigrationFile[] = CANDIDATE_UPGRADE_TAGS.map((tag, index) => ({
  tag,
  hash: `hash-${tag}`,
  when: 1784000000039 + index,
  statements: [`select '${tag}'`],
}));

function productionSnapshot(): CandidateSchemaSnapshot {
  return {
    athletesTable: true,
    researchSavesTable: true,
    verificationRequestsTable: true,
    columns: new Set(["athletes.primary_sport"]),
    indexes: new Set(["college_universe_research_saves_owner_inst_uidx"]),
    constraints: new Set(),
    primarySport: { nullable: false, columnDefault: "'football'::text" },
    additionalSportCheckCodes: null,
    journal: Array.from({ length: 39 }, (_, index) => ({
      hash: `historical-${index}`,
      createdAt: 1790276503119 - index,
    })),
  };
}

function completeSnapshot(): CandidateSchemaSnapshot {
  return {
    ...productionSnapshot(),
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
    journal: [
      ...productionSnapshot().journal,
      ...FILES.map((file) => ({ hash: file.hash, createdAt: file.when })),
    ],
  };
}

function population(overrides: Partial<ProductionPopulation> = {}): ProductionPopulation {
  return {
    userCount: EXPECTED_PRODUCTION_USERS,
    athleteCount: EXPECTED_PRODUCTION_ATHLETES,
    journalRowCount: EXPECTED_PRODUCTION_JOURNAL_ROWS,
    duplicateResearchSaveKeys: 0,
    duplicateOpenVerificationKeys: 0,
    nullPrimarySport: 0,
    nonNullResearchAthleteIds: 0,
    nonNullVerificationAthleteIds: 0,
    additionalSportRows: 0,
    widenedAdditionalSportRows: 0,
    ...overrides,
  };
}

const rehearsal = {
  host: `${AUTHORIZED_REHEARSAL_ENDPOINT_ID}.c-2.us-east-1.aws.neon.tech`,
  database: "neondb",
  pooled: false,
  projectId: PRODUCTION_PROJECT_ID,
  parentBranchId: PRODUCTION_BRANCH_ID,
  branchId: AUTHORIZED_REHEARSAL_BRANCH_ID,
  mode: "rehearsal" as const,
  applyRequested: true,
  authorization: PRODUCTION_PRESERVING_AUTHORIZATION,
  assertion: PRODUCTION_REHEARSAL_ASSERTION,
};

describe("production-preserving upgrade", () => {
  it("inspects production and refuses to apply there", () => {
    const inspect = decideProductionPreservingAccess({
      host: PRODUCTION_POOLED_HOST,
      database: "neondb",
      pooled: true,
      mode: "inspect-production",
      applyRequested: false,
    });
    expect(inspect).toMatchObject({ inspect: true, apply: false });

    const apply = decideProductionPreservingAccess({
      host: PRODUCTION_DIRECT_HOST,
      database: "neondb",
      pooled: false,
      mode: "inspect-production",
      applyRequested: true,
      authorization: PRODUCTION_PRESERVING_AUTHORIZATION,
    });
    expect(apply.apply).toBe(false);
    expect(apply.reasons.join(" ")).toContain("cannot apply");
  });

  it("applies only on a direct production-derived rehearsal branch", () => {
    expect(decideProductionPreservingAccess(rehearsal).apply).toBe(true);
    expect(
      decideProductionPreservingAccess({
        ...rehearsal,
        host: PRODUCTION_DIRECT_HOST,
      }).apply,
    ).toBe(false);
    expect(
      decideProductionPreservingAccess({ ...rehearsal, pooled: true }).apply,
    ).toBe(false);
    expect(
      decideProductionPreservingAccess({
        ...rehearsal,
        branchId: PRODUCTION_BRANCH_ID,
      }).apply,
    ).toBe(false);
    expect(
      decideProductionPreservingAccess({
        ...rehearsal,
        branchId: "br-some-other-child",
      }).apply,
    ).toBe(false);
    expect(
      decideProductionPreservingAccess({
        ...rehearsal,
        host: "ep-other-child.c-2.us-east-1.aws.neon.tech",
      }).apply,
    ).toBe(false);
    expect(
      decideProductionPreservingAccess({
        ...rehearsal,
        host: "ep-rapid-moon-b8fiiy1m.c-14.us-east-1.aws.neon.tech",
      }).apply,
    ).toBe(false);
  });

  it("plans an additive apply for the populated production shape and skips a repeat", () => {
    const first = assessPopulatedUpgrade(productionSnapshot(), FILES, population());
    expect(first.phase).toBe("apply");
    expect(first.write).toBe(true);
    expect(first.journal.wallClock).toBe(true);
    expect(first.journal.newestCreatedAt).toBeGreaterThan(WALL_CLOCK_CREATED_AT);
    expect(first.journal.drizzleKitWouldApply).toEqual([]);
    expect(first.plan.steps.map((step) => step.action)).toEqual([
      "apply",
      "apply",
      "apply",
      "apply",
    ]);

    const repeat = assessPopulatedUpgrade(
      completeSnapshot(),
      FILES,
      population({
        journalRowCount: 43,
        nonNullResearchAthleteIds: 4,
        additionalSportRows: 2,
      }),
    );
    expect(repeat.phase).toBe("skip");
    expect(repeat.write).toBe(false);
  });

  it("refuses a partial schema, a count change, and the empty-database planner", () => {
    const partial = productionSnapshot();
    partial.columns = new Set([
      "athletes.primary_sport",
      "college_universe_research_saves.athlete_id",
    ]);
    const refused = assessPopulatedUpgrade(partial, FILES, population());
    expect(refused.phase).toBe("refuse");
    expect(refused.write).toBe(false);

    const changed = assessPopulatedUpgrade(
      productionSnapshot(),
      FILES,
      population({ userCount: 17 }),
    );
    expect(changed.write).toBe(false);

    const qa = assessP3QaUpgrade(
      {
        databaseName: "athlete_houze_p3_qa",
        userCount: EXPECTED_PRODUCTION_USERS,
        athleteCount: EXPECTED_PRODUCTION_ATHLETES,
        snapshot: productionSnapshot(),
      },
      FILES,
    );
    expect(qa.write).toBe(false);
    expect(qa.reasons.join(" ")).toContain("zero users");
  });

  it("stamps journal rows with the file timestamp and preserves identity hashes", async () => {
    const inserted: Array<{ hash: string; createdAt: number }> = [];
    const assessment = assessPopulatedUpgrade(productionSnapshot(), FILES, population());
    const result = await applyPopulatedUpgrade(assessment, FILES, {
      async applyStatements() {},
      async journalHasHash(hash) {
        return inserted.some((row) => row.hash === hash);
      },
      async insertJournal(hash, createdAt) {
        inserted.push({ hash, createdAt });
      },
    });
    expect(result.applied).toEqual([...CANDIDATE_UPGRADE_TAGS]);
    expect(result.stampedAt).toEqual(FILES.map((file) => file.when));
    expect(journalStampForFile(FILES[0]!)).toBe(FILES[0]!.when);
    expect(Math.max(...result.stampedAt)).toBeLessThan(WALL_CLOCK_CREATED_AT);

    const before = hashIdentityList(["user-b", "user-a"]);
    const after = hashIdentityList(["user-a", "user-b"]);
    expect(before).toBe(after);
    expect(hashIdentityList(["user-a", "user-c"])).not.toBe(before);
  });

  it("builds a rollback that keeps customer rows and refuses assigned scope", () => {
    const rollback = buildDataPreservingRollback(population());
    expect(rollback.ok).toBe(true);
    if (!rollback.ok) return;
    const sql = rollback.statements.join("\n").toLowerCase();
    expect(sql).not.toContain("delete from");
    expect(sql).not.toContain("truncate");
    expect(sql).toContain("drop column if exists athlete_id");
    expect(sql).toContain("set default 'football'");

    const assigned = buildDataPreservingRollback(
      population({ nonNullResearchAthleteIds: 1 }),
    );
    expect(assigned.ok).toBe(false);
  });
});
