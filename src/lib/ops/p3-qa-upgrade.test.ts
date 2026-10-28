import { describe, expect, it } from "vitest";
import { CUSTOMER_SPORT_CODES } from "@/lib/athlete-houze/customer-sports";
import {
  CANDIDATE_UPGRADE_TAGS,
  type CandidateMigrationFile,
  type CandidateSchemaSnapshot,
} from "./candidate-schema-upgrade";
import {
  P3_QA_BRANCH_ID,
  type P3QaAccessInput,
  P3_QA_CONSENT_BRANCH_ID,
  P3_QA_CONSENT_ENDPOINT_ID,
  P3_QA_DATABASE,
  P3_QA_ENDPOINT_ID,
  P3_QA_NON_PRODUCTION_ASSERTION,
  P3_QA_PROJECT_ID,
  P3_QA_UPGRADE_APPLY_AUTHORIZATION,
  SUPERSEDED_P3_QA_BRANCH_ID,
  assessP3QaUpgrade,
  decideP3QaAccess,
  p3QaDatabaseUrlFailure,
} from "./p3-qa-upgrade";
import {
  VERCEL_PREVIEW_QA_DATABASE,
  vercelPreviewIsolationFailures,
} from "../deployment/vercel-preview-isolation";
import {
  P3_QA_ATHLETES,
  P3_QA_JOURNEYS,
  P3_QA_SPORTS,
  certifyP3QaSenders,
  p3QaBaseUrlFailure,
  p3QaFixtureSportsAreCatalogSports,
  reportP3QaJourneys,
} from "./p3-qa-fixtures";

const FILES: CandidateMigrationFile[] = CANDIDATE_UPGRADE_TAGS.map((tag, index) => ({
  tag,
  hash: `hash-${tag}`,
  when: 1784000000039 + index,
  statements: [`select '${tag}'`],
}));

const DIRECT_HOST = "ep-p3-qa-direct.c-1.us-east-1.aws.neon.tech";

function attested(overrides: Partial<P3QaAccessInput> = {}): ReturnType<typeof decideP3QaAccess> {
  return decideP3QaAccess({
    ...{
      host: DIRECT_HOST,
      database: P3_QA_DATABASE,
      projectId: P3_QA_PROJECT_ID,
      branchId: P3_QA_BRANCH_ID,
      assertion: P3_QA_NON_PRODUCTION_ASSERTION,
      applyRequested: false as const,
    },
    ...overrides,
  });
}

function through0038(journalCount = 39): CandidateSchemaSnapshot {
  return {
    athletesTable: true,
    researchSavesTable: true,
    verificationRequestsTable: true,
    columns: new Set(["athletes.primary_sport"]),
    indexes: new Set(["college_universe_research_saves_owner_inst_uidx"]),
    constraints: new Set(),
    primarySport: { nullable: false, columnDefault: "'football'::text" },
    additionalSportCheckCodes: null,
    journal: Array.from({ length: journalCount }, (_, index) => ({
      hash: `prior-${index}`,
      createdAt: index === journalCount - 1 ? 1_792_426_481_895 : 1_784_000_000_000 + index,
    })),
  };
}

describe("P3 QA upgrade gate", () => {
  it("stays closed until the isolated database is identified", () => {
    expect(decideP3QaAccess({ applyRequested: true }).classification).toBe("unconfigured");
    expect(
      decideP3QaAccess({
        host: "ep-rough-shadow-adoal8x9.c-2.us-east-1.aws.neon.tech",
        database: "neondb",
        projectId: P3_QA_PROJECT_ID,
        branchId: P3_QA_BRANCH_ID,
        assertion: P3_QA_NON_PRODUCTION_ASSERTION,
        applyRequested: true,
        applyAuthorization: P3_QA_UPGRADE_APPLY_AUTHORIZATION,
      }),
    ).toMatchObject({ classification: "production", inspect: false, apply: false });
    expect(
      decideP3QaAccess({
        host: "ep-spring-base-atxgcqmq.c-9.us-east-1.aws.neon.tech",
        database: "athlete_houze_football_beta_preview",
        projectId: "broad-smoke-50912630",
        applyRequested: true,
        applyAuthorization: P3_QA_UPGRADE_APPLY_AUTHORIZATION,
      }).classification,
    ).toBe("archived");
  });

  it("inspects the attested P3 database and applies only with separate authorization", () => {
    expect(attested().apply).toBe(false);
    expect(attested({ applyRequested: true }).apply).toBe(false);
    expect(
      attested({
        applyRequested: true,
        pooled: true,
        applyAuthorization: P3_QA_UPGRADE_APPLY_AUTHORIZATION,
      }).apply,
    ).toBe(false);
    expect(
      attested({
        host: "ep-p3-qa-direct-pooler.c-1.us-east-1.aws.neon.tech",
        applyRequested: true,
        applyAuthorization: P3_QA_UPGRADE_APPLY_AUTHORIZATION,
      }),
    ).toMatchObject({ inspect: true, apply: false });
    expect(
      attested({
        applyRequested: true,
        applyAuthorization: P3_QA_UPGRADE_APPLY_AUTHORIZATION,
      }),
    ).toMatchObject({ classification: "p3-qa", inspect: true, apply: true, reasons: [] });
    expect(attested({ host: "/var/run/postgresql" }).inspect).toBe(false);
    expect(attested({ branchId: SUPERSEDED_P3_QA_BRANCH_ID }).inspect).toBe(false);
    expect(attested({ branchId: SUPERSEDED_P3_QA_BRANCH_ID }).reasons.join(" ")).toMatch(
      /br-snowy-mountain-b8n7w79a/,
    );
  });

  it("refuses a Vercel preview that could expose production data or live users", () => {
    expect(VERCEL_PREVIEW_QA_DATABASE).toBe(P3_QA_DATABASE);
    expect(vercelPreviewIsolationFailures({ VERCEL_ENV: "production" })).toEqual([]);
    expect(vercelPreviewIsolationFailures({})).toEqual([]);
    const safe = vercelPreviewIsolationFailures({
      VERCEL_ENV: "preview",
      DATABASE_URL:
        "postgresql://qa:pw@ep-candidate.c-1.us-east-1.aws.neon.tech/athlete_houze_p3_qa",
      CLERK_SECRET_KEY: "sk_test_example",
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_example",
    });
    expect(safe).toEqual([]);
    const production = vercelPreviewIsolationFailures({
      VERCEL_ENV: "preview",
      DATABASE_URL: "postgresql://qa:pw@ep-rough-shadow-adoal8x9.c-2.us-east-1.aws.neon.tech/neondb",
      CLERK_SECRET_KEY: "sk_live_example",
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_example",
    });
    expect(production.join(" ")).toMatch(/production/);
    expect(production.join(" ")).toMatch(/live Clerk/);
    expect(production.join(" ")).not.toMatch(/pw/);
  });

  it("writes only the empty wall-clock journal reported for P3 QA", () => {
    const ready = assessP3QaUpgrade(
      {
        databaseName: P3_QA_DATABASE,
        userCount: 0,
        athleteCount: 0,
        snapshot: through0038(),
      },
      FILES,
    );
    expect(ready.plan.action).toBe("apply");
    expect(ready.write).toBe(true);

    const populated = assessP3QaUpgrade(
      {
        databaseName: P3_QA_DATABASE,
        userCount: 0,
        athleteCount: 1,
        snapshot: through0038(),
      },
      FILES,
    );
    expect(populated.write).toBe(false);

    const partial = through0038();
    partial.columns = new Set(["athletes.primary_sport", "college_universe_research_saves.athlete_id"]);
    const refused = assessP3QaUpgrade(
      { databaseName: P3_QA_DATABASE, userCount: 0, athleteCount: 0, snapshot: partial },
      FILES,
    );
    expect(refused.plan.action).toBe("refuse");
    expect(refused.write).toBe(false);

    const finished = through0038(43);
    finished.columns = new Set([
      "athletes.primary_sport",
      "college_universe_research_saves.athlete_id",
      "college_universe_verification_requests.athlete_id",
      "athlete_additional_sports.id",
      "athlete_additional_sports.athlete_id",
      "athlete_additional_sports.sport_code",
      "athlete_additional_sports.role_code",
      "athlete_additional_sports.created_at",
    ]);
    finished.indexes = new Set([
      "college_universe_research_saves_athlete_inst_uidx",
      "college_universe_research_saves_legacy_owner_inst_uidx",
      "college_universe_research_saves_athlete_idx",
      "college_universe_verification_athlete_open_uidx",
      "college_universe_verification_legacy_open_uidx",
      "college_universe_verification_requests_athlete_idx",
      "athlete_additional_sports_athlete_sport_uidx",
      "athlete_additional_sports_athlete_idx",
    ]);
    finished.constraints = new Set([
      "college_universe_research_saves_athlete_fk",
      "college_universe_verification_requests_athlete_fk",
      "athlete_additional_sports_athlete_fk",
      "athlete_additional_sports_code_chk",
    ]);
    finished.primarySport = { nullable: true, columnDefault: null };
    finished.additionalSportCheckCodes = [...CUSTOMER_SPORT_CODES];
    const skip = assessP3QaUpgrade(
      { databaseName: P3_QA_DATABASE, userCount: 0, athleteCount: 0, snapshot: finished },
      FILES,
    );
    expect(skip.plan.action).toBe("skip");
    expect(skip.write).toBe(false);
  });
});

describe("P3 QA acceptance fixtures", () => {
  it("covers five catalog sports, two guardian athletes, and one coach grant", () => {
    expect(p3QaFixtureSportsAreCatalogSports()).toBe(true);
    expect(P3_QA_SPORTS).toEqual(["football", "basketball", "volleyball", "soccer", "track-and-field"]);
    expect(P3_QA_ATHLETES.filter((athlete) => athlete.owner === "guardian")).toHaveLength(2);
    expect(P3_QA_ATHLETES.filter((athlete) => athlete.coachMayRead)).toEqual([
      expect.objectContaining({ sport: "football", owner: "athlete" }),
    ]);
    expect(P3_QA_JOURNEYS).toHaveLength(14);
    expect(new Set(P3_QA_JOURNEYS.map((journey) => journey.id)).size).toBe(14);
  });

  it("does not count blocked journeys or synthetic senders as passed or connected", () => {
    const blocked = reportP3QaJourneys({});
    expect(blocked.every((journey) => journey.status === "blocked")).toBe(true);
    expect(blocked.some((journey) => journey.status === "passed")).toBe(false);

    const readyLooking = reportP3QaJourneys({
      PLAYWRIGHT_BASE_URL: "https://athlete-houze-candidate.vercel.app",
      CLERK_SECRET_KEY: "sk_test_example",
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_example",
      E2E_USER_A_EMAIL: "qa-athlete@example.test",
      E2E_USER_B_EMAIL: "qa-guardian@example.test",
      E2E_USER_C_EMAIL: "qa-coach@example.test",
    });
    expect(readyLooking.every((journey) => journey.status === "blocked")).toBe(true);

    expect(p3QaBaseUrlFailure(undefined)).toMatch(/not set/);
    expect(p3QaBaseUrlFailure("https://beta.athletehouze.com")).toMatch(/archived|production/);
    expect(p3QaBaseUrlFailure("https://athletehouze.com")).toMatch(/archived|production/);
    expect(p3QaDatabaseUrlFailure(undefined)).toMatch(/not set/);
    expect(
      p3QaDatabaseUrlFailure(
        "postgresql://qa:pw@ep-spring-base-atxgcqmq-pooler.c-1.us-east-1.aws.neon.tech/athlete_houze_football_beta_preview",
      ),
    ).toMatch(/archived/);
    expect(
      p3QaDatabaseUrlFailure(
        "postgresql://qa:pw@ep-rough-shadow-adoal8x9-pooler.c-1.us-east-1.aws.neon.tech/neondb",
      ),
    ).toMatch(/production/);
    expect(
      p3QaDatabaseUrlFailure(
        `postgresql://qa:pw@${P3_QA_ENDPOINT_ID}-pooler.c-14.us-east-1.aws.neon.tech/${P3_QA_DATABASE}`,
      ),
    ).toBeNull();
    const consentUrl = `postgresql://qa:pw@${P3_QA_CONSENT_ENDPOINT_ID}-pooler.c-14.us-east-1.aws.neon.tech/${P3_QA_DATABASE}`;
    const consentDirect = `postgresql://qa:pw@${P3_QA_CONSENT_ENDPOINT_ID}.c-14.us-east-1.aws.neon.tech/${P3_QA_DATABASE}`;
    const consentIdentity = { projectId: P3_QA_PROJECT_ID, branchId: P3_QA_CONSENT_BRANCH_ID };
    expect(p3QaDatabaseUrlFailure(consentUrl, consentIdentity)).toBeNull();
    expect(p3QaDatabaseUrlFailure(consentDirect, consentIdentity)).toBeNull();
    expect(p3QaDatabaseUrlFailure(consentUrl)).toMatch(/br-winter-moon-b8xptr0l/);
    expect(
      p3QaDatabaseUrlFailure(consentUrl, { projectId: P3_QA_PROJECT_ID, branchId: P3_QA_BRANCH_ID }),
    ).toMatch(/br-winter-moon-b8xptr0l/);
    expect(
      p3QaDatabaseUrlFailure(
        `postgresql://qa:pw@${P3_QA_CONSENT_ENDPOINT_ID}.c-14.us-east-1.aws.neon.tech/neondb`,
        consentIdentity,
      ),
    ).toMatch(/athlete_houze_p3_qa/);
    expect(
      p3QaDatabaseUrlFailure(
        "postgresql://qa:pw@ep-other-branch-b8zzzzzz.c-14.us-east-1.aws.neon.tech/athlete_houze_p3_qa",
        consentIdentity,
      ),
    ).toMatch(/verified P3 QA branch/);
    expect(
      p3QaDatabaseUrlFailure(
        "postgresql://qa:pw@ep-rough-shadow-adoal8x9.c-2.us-east-1.aws.neon.tech/neondb",
        consentIdentity,
      ),
    ).toMatch(/production/);
    expect(decideP3QaAccess({
      host: `${P3_QA_CONSENT_ENDPOINT_ID}.c-14.us-east-1.aws.neon.tech`,
      database: P3_QA_DATABASE,
      projectId: P3_QA_PROJECT_ID,
      branchId: P3_QA_CONSENT_BRANCH_ID,
      assertion: P3_QA_NON_PRODUCTION_ASSERTION,
      applyRequested: true,
      applyAuthorization: P3_QA_UPGRADE_APPLY_AUTHORIZATION,
    }).apply).toBe(false);
    expect(p3QaDatabaseUrlFailure("postgresql://qa:pw@127.0.0.1:5432/athlete_houze_test")).toBeNull();

    const senders = certifyP3QaSenders({});
    expect(senders.find((sender) => sender.source === "nil_base")?.status).toBe("planned");
    expect(senders.filter((sender) => sender.source !== "nil_base").every((sender) => sender.status === "blocked")).toBe(true);
    expect(senders.every((sender) => sender.connected === false)).toBe(true);
  });
});
