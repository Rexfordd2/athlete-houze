import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeInstitutionName } from "@/lib/college-universe/identity";
import type {
  CollegeAthleticProgramRecord,
  CollegeInstitutionRecord,
} from "@/lib/college-universe/types";
import type { OutreachDraft, ParsedWeeklyPackage, RecruitingTarget } from "./types";
import {
  applyVerifiedRecommendationPolicy,
  classifyRecommendationTarget,
  enforceVerifiedRecommendationPackage,
  recommendationCatalogEnforcementEnabled,
  RECOMMENDATION_ELIGIBILITY_UNAVAILABLE,
  type RecommendationCatalogRow,
} from "./recommendation-eligibility";

const catalogDouble = vi.hoisted(() => ({
  pairs: [] as RecommendationCatalogRow[],
  institutions: [] as CollegeInstitutionRecord[],
  error: null as Error | null,
  exposePairs: true,
}));

vi.mock("@/lib/college-universe/get-store", () => ({
  getCollegeUniverseStore: () => {
    if (catalogDouble.error) throw catalogDouble.error;
    return {
      listInstitutions: async () => catalogDouble.institutions,
      listFootballProgramInstitutionPairs: catalogDouble.exposePairs
        ? async () => catalogDouble.pairs
        : undefined,
    };
  },
}));

function institution(
  partial: Partial<CollegeInstitutionRecord> & Pick<CollegeInstitutionRecord, "id" | "officialName" | "state">,
): CollegeInstitutionRecord {
  return {
    publicKey: partial.id,
    ipedsUnitid: null,
    scorecardId: null,
    opeid: null,
    federalSchoolCode: null,
    normalizedName: normalizeInstitutionName(partial.officialName),
    institutionType: null,
    ownershipControl: null,
    degreeLevels: [],
    accreditationStatus: null,
    city: null,
    zipCode: null,
    country: "US",
    latitude: null,
    longitude: null,
    officialWebsite: null,
    admissionsUrl: null,
    financialAidUrl: null,
    academicProgramUrl: null,
    institutionStatus: "current",
    studentPopulation: null,
    campusEnvironment: null,
    predominantDegree: null,
    avgNetPrice: null,
    completionRate: null,
    retentionRate: null,
    intendedMajors: [],
    legacySchoolId: null,
    isPublished: true,
    lastVerifiedAt: null,
    ...partial,
  };
}

function program(
  partial: Partial<CollegeAthleticProgramRecord> &
    Pick<CollegeAthleticProgramRecord, "id" | "institutionId">,
): CollegeAthleticProgramRecord {
  return {
    publicKey: partial.id,
    sport: "football",
    genderCategory: "men",
    designation: "varsity",
    governingBody: "ncaa",
    division: "III",
    subdivision: null,
    conference: null,
    programStatus: "active",
    announcedStartSeason: null,
    lastCompetitionSeason: null,
    officialAthleticsUrl: "https://athletics.example.edu/football",
    sportPageUrl: null,
    staffPageUrl: null,
    rosterPageUrl: null,
    schedulePageUrl: null,
    recruitingQuestionnaireUrl: null,
    verificationStatus: "verified",
    isPublished: true,
    lastVerifiedAt: "2026-10-01",
    ...partial,
  };
}

function row(
  school: CollegeInstitutionRecord,
  athletic: CollegeAthleticProgramRecord,
): RecommendationCatalogRow {
  return { institution: school, program: athletic };
}

function target(name: string, rank: number, tier = "best_25"): RecruitingTarget {
  return {
    id: `target-${rank}`,
    athleteId: "synthetic-athlete",
    organizationId: `org-${rank}`,
    organizationName: name,
    opportunityLevel: "college",
    bestContactPathType: "staff_directory",
    bestContactUrl: "https://athletics.example.edu/staff",
    verificationStatus: "fallback_only",
    contactPriority: "fallback",
    recheckAfter: "",
    nextAction: "Review the official page",
    warnings: "needs_contact_enrichment",
    missingProof: "",
    targetTier: tier,
    targetRank: rank,
    pathwayType: "tackle",
    isFallback: true,
    whyThisTarget: "Engine proposal",
    expansionTier: "fallback",
    fitReason: "Engine proposal",
    whyRecommended: "Engine proposal",
    riskWarning: "",
    reviewFlags: ["fallback_only"],
  };
}

function draft(name: string): OutreachDraft {
  return {
    id: `draft-${name}`,
    athleteId: "synthetic-athlete",
    organizationName: name,
    draftSubject: `Inquiry — ${name}`,
    draftBody: "Draft only — personalize before copy/paste.",
    followUpDays: 7,
    warnings: "Draft-only",
    draftOnly: true,
  };
}

const texas = institution({
  id: "inst-texas",
  officialName: "University of Texas at Austin",
  state: "TX",
});
const texasProgram = program({
  id: "11111111-1111-4111-8111-111111111111",
  institutionId: texas.id,
  programName: "University of Texas at Austin",
  governingBody: "ncaa",
});
const andrew = institution({ id: "inst-andrew", officialName: "Andrew College", state: "GA" });
const andrewProgram = program({
  id: "22222222-2222-4222-8222-222222222222",
  institutionId: andrew.id,
  programName: "Andrew College",
  governingBody: "njcaa",
  verificationStatus: "source_reported",
});
const schreiner = institution({
  id: "inst-schreiner",
  officialName: "Schreiner University",
  state: "TX",
});
const wiley = institution({ id: "inst-wiley", officialName: "Wiley University", state: "TX" });
const bakerKs = institution({ id: "inst-baker-ks", officialName: "Baker University", state: "KS" });
const bakerMi = institution({ id: "inst-baker-mi", officialName: "Baker College", state: "MI" });
const highlands = institution({
  id: "inst-highlands",
  officialName: "Highlands College of Montana Tech",
  state: "MT",
});
const montanaTech = institution({
  id: "inst-mtech",
  officialName: "Montana Technological University",
  state: "MT",
});
const montanaProgram = program({
  id: "33333333-3333-4333-8333-333333333333",
  institutionId: montanaTech.id,
  programName: "Montana Technological University",
  governingBody: "naia",
  verificationStatus: "source_reported",
  sourceProvider: "eada",
});
const sanDiego = institution({
  id: "inst-sdsu",
  officialName: "San Diego State University",
  state: "CA",
});
const sanDiegoValley = institution({
  id: "inst-sdsu-valley",
  officialName: "San Diego State University Imperial Valley Campus",
  state: "CA",
});
const sanDiegoProgram = program({
  id: "77777777-7777-4777-8777-777777777777",
  institutionId: sanDiego.id,
  programName: "San Diego State University",
});
const claremont = institution({
  id: "inst-cmc",
  officialName: "Claremont McKenna College",
  state: "CA",
});
const claremontProgram = program({
  id: "44444444-4444-4444-8444-444444444444",
  institutionId: claremont.id,
  programName: "Claremont McKenna-Harvey Mudd-Scripps Colleges",
});
const harvey = institution({ id: "inst-hmu", officialName: "Harvey Mudd College", state: "CA" });
const pennWest = ["Edinboro", "California", "Clarion"].map((campus, index) => {
  const school = institution({
    id: `inst-pennwest-${index}`,
    officialName: "Pennsylvania Western University",
    state: "PA",
  });
  return row(
    school,
    program({
      id: `55555555-5555-4555-8555-55555555555${index}`,
      institutionId: school.id,
      programName: `Pennsylvania Western University, ${campus}`,
    }),
  );
});
const snow = institution({ id: "inst-snow", officialName: "Snow College", state: "UT" });
const snowRichfield = institution({
  id: "inst-snow-richfield",
  officialName: "Snow College Richfield Campus",
  state: "UT",
});
const snowProgram = program({
  id: "66666666-6666-4666-8666-666666666666",
  institutionId: snow.id,
  programName: "Snow College",
  governingBody: "njcaa",
  verificationStatus: "source_reported",
});

const rows: RecommendationCatalogRow[] = [
  row(texas, texasProgram),
  row(andrew, andrewProgram),
  row(montanaTech, montanaProgram),
  row(claremont, claremontProgram),
  row(snow, snowProgram),
  row(sanDiego, sanDiegoProgram),
  ...pennWest,
];
const institutions = [
  texas,
  andrew,
  schreiner,
  wiley,
  bakerKs,
  bakerMi,
  highlands,
  montanaTech,
  claremont,
  harvey,
  snow,
  snowRichfield,
  sanDiego,
  sanDiegoValley,
  ...pennWest.map((entry) => entry.institution),
];

describe("verified recommendation eligibility", () => {
  it("keeps one verified program and ignores a missing recruiting contact", () => {
    const decision = classifyRecommendationTarget(
      "University of Texas at Austin",
      rows,
      institutions,
    );
    expect(decision).toMatchObject({
      outcome: "eligible",
      programId: texasProgram.id,
      method: "exact_program_name",
    });
  });

  it("withholds a source-reported program even when the engine marks the contact verified", () => {
    const decision = classifyRecommendationTarget("Andrew College", rows, institutions);
    expect(decision).toMatchObject({
      outcome: "withheld",
      reason: "source_reported_unverified",
      programId: andrewProgram.id,
    });
    expect(decision.outcome === "withheld" && decision.explanation).not.toMatch(
      /does not sponsor/i,
    );
  });

  it("withholds an ambiguous short name and a missing catalog program", () => {
    expect(classifyRecommendationTarget("Baker", rows, institutions)).toMatchObject({
      outcome: "withheld",
      reason: "ambiguous_name",
    });
    const missing = classifyRecommendationTarget("Schreiner University", rows, institutions);
    expect(missing).toMatchObject({
      outcome: "withheld",
      reason: "missing_program",
      institutionId: schreiner.id,
    });
    expect(missing.outcome === "withheld" && missing.explanation).toMatch(/missing from our catalog/i);
    expect(missing.outcome === "withheld" && missing.explanation).toMatch(
      /not that the institution does not sponsor football/i,
    );
    expect(classifyRecommendationTarget("Wiley (TX)", rows, institutions)).toMatchObject({
      outcome: "withheld",
      reason: "missing_program",
      institutionId: wiley.id,
    });
  });

  it("uses the Montana Tech alias and does not select Highlands", () => {
    const decision = classifyRecommendationTarget("Montana Tech (MT)", rows, institutions);
    expect(decision).toMatchObject({
      outcome: "withheld",
      reason: "source_reported_unverified",
      programId: montanaProgram.id,
      institutionId: montanaTech.id,
    });
  });

  it("accepts one joint program name and withholds a single member campus", () => {
    expect(
      classifyRecommendationTarget(
        "Claremont McKenna-Harvey Mudd-Scripps Colleges",
        rows,
        institutions,
      ),
    ).toMatchObject({
      outcome: "eligible",
      programId: claremontProgram.id,
      method: "exact_program_name",
    });
    expect(classifyRecommendationTarget("Harvey Mudd College", rows, institutions)).toMatchObject({
      outcome: "withheld",
      reason: "joint_program",
    });
    expect(
      classifyRecommendationTarget("Pennsylvania Western University", rows, institutions),
    ).toMatchObject({ outcome: "withheld", reason: "ambiguous_name" });
    expect(classifyRecommendationTarget("Snow College", rows, institutions)).toMatchObject({
      outcome: "withheld",
      reason: "source_reported_unverified",
      programId: snowProgram.id,
    });
    expect(classifyRecommendationTarget("San Diego State University", rows, institutions)).toMatchObject({
      outcome: "eligible",
      programId: sanDiegoProgram.id,
    });
  });

  it("returns the verified targets it can prove and does not pad the board", () => {
    const pkg: ParsedWeeklyPackage = {
      parsedAt: "2026-10-22T00:00:00.000Z",
      best25Targets: [
        target("University of Texas at Austin", 1),
        target("Andrew College", 2),
        target("Schreiner University", 3),
      ],
      additional75Targets: [target("Baker", 1, "additional_75"), target("Wiley (TX)", 2, "additional_75")],
      outreachDrafts: [draft("University of Texas at Austin"), draft("Andrew College")],
      missingProof: [],
      pathwaySummary: null,
      targetExpansionReportMd: "",
      readmeWeeklyUseMd: "",
    };
    const applied = applyVerifiedRecommendationPolicy(pkg, rows, institutions);
    expect(applied.package.best25Targets.map((item) => item.organizationName)).toEqual([
      "University of Texas at Austin",
    ]);
    expect(applied.package.best25Targets[0]?.canonicalProgramId).toBe(texasProgram.id);
    expect(applied.package.best25Targets[0]?.verificationStatus).toBe("fallback_only");
    expect(applied.package.additional75Targets).toEqual([]);
    expect(applied.package.outreachDrafts.map((item) => item.organizationName)).toEqual([
      "University of Texas at Austin",
    ]);
    expect(applied.package.pathwaySummary?.verifiedRecommendationCount).toBe(1);
    expect(applied.package.pathwaySummary?.withheldCount).toBe(4);
    expect(applied.package.pathwaySummary?.eligibilityNote).toMatch(/not filled out to 100/i);
    expect(applied.package.pathwaySummary?.eligibilityNote).toMatch(/contact availability/i);
    expect(applied.decisions).toHaveLength(5);
  });

  it("keeps the first canonical program and drops a later duplicate", () => {
    const pkg: ParsedWeeklyPackage = {
      parsedAt: "2026-10-22T00:00:00.000Z",
      best25Targets: [
        target("University of Texas at Austin", 4),
        target("University of Texas at Austin", 9),
      ],
      additional75Targets: [target("University of Texas at Austin", 2, "additional_75")],
      outreachDrafts: [draft("University of Texas at Austin")],
      missingProof: [],
      pathwaySummary: null,
      targetExpansionReportMd: "",
      readmeWeeklyUseMd: "",
    };
    const applied = applyVerifiedRecommendationPolicy(pkg, rows, institutions);
    expect(applied.package.best25Targets).toHaveLength(1);
    expect(applied.package.best25Targets[0]?.targetRank).toBe(1);
    expect(applied.package.best25Targets[0]?.canonicalProgramId).toBe(texasProgram.id);
    expect(applied.package.additional75Targets).toEqual([]);
    expect(applied.package.pathwaySummary?.withheldCount).toBe(0);
    expect(applied.package.pathwaySummary?.eligibilityNote).toMatch(
      /2 duplicate program matches were kept once/,
    );
  });
});

describe("verified recommendation enforcement", () => {
  const databaseUrl = "postgres://example.test/athlete_houze_p3_qa";

  function mixedPackage(): ParsedWeeklyPackage {
    return {
      parsedAt: "2026-10-22T00:00:00.000Z",
      best25Targets: [
        target("University of Texas at Austin", 1),
        target("Andrew College", 2),
        target("Schreiner University", 3),
        target("University of Texas at Austin", 4),
      ],
      additional75Targets: [],
      outreachDrafts: [draft("Andrew College"), draft("University of Texas at Austin")],
      missingProof: [],
      pathwaySummary: null,
      targetExpansionReportMd: "",
      readmeWeeklyUseMd: "",
    };
  }

  beforeEach(() => {
    catalogDouble.pairs = rows;
    catalogDouble.institutions = institutions;
    catalogDouble.error = null;
    catalogDouble.exposePairs = true;
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "db");
    vi.stubEnv("DATABASE_URL", databaseUrl);
    vi.stubEnv("RECRUITING_ENGINE_MODE", "external");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("runs the catalog gate when NODE_ENV is test and the session store is the database", async () => {
    expect(process.env.NODE_ENV).toBe("test");
    expect(recommendationCatalogEnforcementEnabled()).toBe(true);
    const enforced = await enforceVerifiedRecommendationPackage(mixedPackage());
    expect(enforced.ok).toBe(true);
    if (!enforced.ok) return;
    expect(enforced.package.best25Targets.map((item) => item.organizationName)).toEqual([
      "University of Texas at Austin",
    ]);
    expect(enforced.package.best25Targets[0]?.canonicalProgramId).toBe(texasProgram.id);
    expect(enforced.package.best25Targets[0]?.targetRank).toBe(1);
    expect(enforced.package.best25Targets[0]?.verificationStatus).toBe("fallback_only");
    expect(enforced.package.outreachDrafts.map((item) => item.organizationName)).toEqual([
      "University of Texas at Austin",
    ]);
    expect(enforced.package.pathwaySummary?.eligibilityNote).toMatch(/not filled out to 100/i);
    expect(enforced.package.pathwaySummary?.eligibilityNote).toMatch(
      /1 duplicate program matches were kept once/,
    );
  });

  it("still filters a dev-seed package when the database catalog is in use", async () => {
    vi.stubEnv("RECRUITING_ENGINE_MODE", "dev_seed");
    expect(recommendationCatalogEnforcementEnabled()).toBe(true);
    const enforced = await enforceVerifiedRecommendationPackage(mixedPackage());
    expect(enforced.ok).toBe(true);
    if (!enforced.ok) return;
    expect(enforced.package.best25Targets).toHaveLength(1);
    expect(enforced.package.best25Targets[0]?.canonicalProgramId).toBe(texasProgram.id);
  });

  it("does not filter when session storage is JSON and there is no catalog to check", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("RECRUITING_BOARD_SESSION_STORE", "json");
    expect(recommendationCatalogEnforcementEnabled()).toBe(false);
    const enforced = await enforceVerifiedRecommendationPackage(mixedPackage());
    expect(enforced.ok).toBe(true);
    if (!enforced.ok) return;
    expect(enforced.package.best25Targets).toHaveLength(4);
    expect(enforced.package.best25Targets[1]?.canonicalProgramId).toBeUndefined();
  });

  it("fails closed when the catalog is empty or cannot be loaded", async () => {
    catalogDouble.pairs = [];
    const empty = await enforceVerifiedRecommendationPackage(mixedPackage());
    expect(empty).toEqual({
      ok: false,
      publicError: RECOMMENDATION_ELIGIBILITY_UNAVAILABLE,
      code: "RECOMMENDATION_ELIGIBILITY_UNAVAILABLE",
    });

    catalogDouble.pairs = rows;
    catalogDouble.exposePairs = false;
    const missing = await enforceVerifiedRecommendationPackage(mixedPackage());
    expect(missing.ok).toBe(false);

    catalogDouble.exposePairs = true;
    catalogDouble.error = new Error("catalog unavailable");
    const thrown = await enforceVerifiedRecommendationPackage(mixedPackage());
    expect(thrown.ok).toBe(false);
    if (!thrown.ok) {
      expect(thrown.publicError).toBe(RECOMMENDATION_ELIGIBILITY_UNAVAILABLE);
    }
  });
});
