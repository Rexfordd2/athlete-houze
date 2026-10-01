import { describe, expect, it } from "vitest";
import { FEATURE_READINESS } from "@/lib/athlete-houze/readiness-labels";
import { buildCollegeCoverageReport } from "@/lib/college-universe/coverage";
import {
  countRecruitingRelevantInstitutions,
  isRecruitingRelevantInstitution,
} from "@/lib/college-universe/recruiting-relevant";
import { searchCollegesPage } from "@/lib/college-universe/search";
import {
  createMemoryCollegeUniverseStore,
  resetMemoryCollegeUniverseStoreForTests,
} from "@/lib/college-universe/store-memory";
import { evaluateFitMap } from "@/lib/fitmap/engine/evaluate";
import { evaluateFitMapForBoard } from "@/lib/fitmap/engine/evaluate-for-board";
import { emptyPreferenceInput } from "@/lib/fitmap/engine/evaluate";
import { buildFitMapHubView } from "@/lib/fitmap/experience/build-hub";
import { mergeFitMapMissingProof } from "@/lib/fitmap/experience/fitmap-proof-gaps";
import {
  collectCompareCandidates,
  seedCompareSelection,
} from "@/lib/fitmap/experience/compare-candidates";
import { decideFitMapHomeAction } from "@/lib/fitmap/experience/fitmap-home-action";
import {
  fitMapProgramHref,
  programIdFromFitMapHref,
  resolveBoardProgram,
} from "@/lib/fitmap/experience/program-route";
import {
  buildTargetProvenance,
  canDescribeVerifiedCurrent,
  evidenceQualityMayBeAligned,
  formatProvenanceDate,
  provenanceEvidenceState,
  provenanceEvidenceStateLabel,
} from "@/lib/fitmap/experience/provenance";
import { buildCollegeFitShortlist } from "@/lib/recruiting-board/college-fit-shortlist";
import { buildReadyToActChecklist } from "@/lib/recruiting-board/decide-recruiting-next-action";
import {
  assessProofLinkReadiness,
  mergeMissingPublicLinkProof,
} from "@/lib/recruiting-board/proof-readiness";
import { scopeRecruitingBoardRowId } from "@/lib/recruiting-board/session-db-mapper";
import { userFacingSourceCopy } from "@/lib/recruiting-board/source-mode";
import type { RecruitingIntakeInput, RecruitingTarget } from "@/lib/recruiting-board/types";
import { buildFitMapCompareView, FITMAP_COMPARE_MAX } from "@/lib/fitmap/experience/build-compare";
import { readFileSync } from "node:fs";
import path from "node:path";

const SESSION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_SESSION = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function makeTarget(overrides: Partial<RecruitingTarget> = {}): RecruitingTarget {
  return {
    id: "local-qb-1",
    athleteId: "claim-athlete",
    organizationId: "cu_prog_state_u",
    organizationName: "State University",
    opportunityLevel: "college_fbs",
    bestContactPathType: "program_page",
    bestContactUrl: "https://example.edu/football",
    verificationStatus: "verified_current",
    contactPriority: "primary",
    recheckAfter: "2026-08-09",
    nextAction: "Confirm the official athletics page.",
    warnings: "",
    missingProof: "",
    targetTier: "best_25",
    targetRank: 1,
    pathwayType: "tackle",
    isFallback: false,
    whyThisTarget: "Nearby FBS pathway",
    expansionTier: "nearby_fit",
    fitReason: "Matches listed level near your region",
    whyRecommended: "Matches listed level near your region",
    riskWarning: "",
    reviewFlags: [],
    ...overrides,
  };
}

function makeIntake(overrides: Partial<RecruitingIntakeInput> = {}): RecruitingIntakeInput {
  return {
    athleteId: "claim-athlete",
    position: "QB",
    gradYear: "2027",
    currentLevel: "high_school",
    desiredLevels: ["college_fbs", "college_fcs"],
    statesRegions: ["TX", "CA", "GA"],
    countryPreference: "US",
    footballType: "tackle",
    urgency: "medium",
    academicGpaOptional: "3.5+",
    ...overrides,
  };
}

describe("FitMap Test A acceptance regressions", () => {
  it("keeps Recruiting FitMap Guided / live_beta", () => {
    expect(FEATURE_READINESS.fitmap).toBe("guided-demo");
  });

  it("follows the exact generated FitMap Home href into a resolvable program profile", () => {
    const scopedId = scopeRecruitingBoardRowId(SESSION_ID, "local-qb-1");
    const universeId = "cu_prog_state_u";
    const legacyId = "legacy-public-ut";
    const targets = [
      makeTarget({ id: scopedId, organizationId: universeId }),
      makeTarget({
        id: "legacy-row",
        organizationId: legacyId,
        organizationName: "Legacy College",
      }),
    ];
    const hub = buildFitMapHubView({
      sessionId: SESSION_ID,
      targets,
      nextActionInput: { sessionId: SESSION_ID, status: "completed" },
    });
    const generated = hub.programLinks[0];
    expect(generated).toBeDefined();
    expect(generated?.href).toBe(fitMapProgramHref(targets[0]!.id, SESSION_ID));
    expect(generated?.href).not.toContain(`${SESSION_ID}:`);
    expect(generated?.href).toContain(`session=${SESSION_ID}`);

    const fromHref = programIdFromFitMapHref(generated!.href);
    expect(
      resolveBoardProgram({
        programId: fromHref,
        sessionId: SESSION_ID,
        targets,
      })?.organizationName,
    ).toBe("State University");

    expect(
      resolveBoardProgram({
        programId: universeId,
        sessionId: SESSION_ID,
        targets,
      })?.id,
    ).toBe(scopedId);

    expect(
      resolveBoardProgram({
        programId: legacyId,
        sessionId: SESSION_ID,
        targets,
      })?.organizationName,
    ).toBe("Legacy College");

    expect(
      resolveBoardProgram({
        programId: `${OTHER_SESSION}:local-qb-1`,
        sessionId: SESSION_ID,
        targets,
      }),
    ).toBeNull();

    expect(
      resolveBoardProgram({
        programId: "%E0%A4%A",
        sessionId: SESSION_ID,
        targets,
      }),
    ).toBeNull();
  });

  it("shows Review your top programs for a completed claim-only board with targets", () => {
    const action = decideFitMapHomeAction({
      sessionId: SESSION_ID,
      status: "completed",
      targetCount: 25,
      nextActionInput: { sessionId: SESSION_ID, status: "completed" },
    });
    expect(action.actionKey).toBe("review_top_programs");
    expect(action.title).toMatch(/review your top programs/i);
    expect(action.ctaLabel).not.toMatch(/build board/i);
    expect(action.whyItMatters).toMatch(/25/);
    expect(action.whyItMatters).not.toMatch(/has not been created yet/i);
    expect(action.whyItMatters).toMatch(/Passport/);
    expect(action.whyItMatters).toMatch(/Autopilot/);

    expect(
      decideFitMapHomeAction({
        sessionId: SESSION_ID,
        status: "completed_empty",
        targetCount: 0,
        nextActionInput: { sessionId: SESSION_ID, status: "completed_empty" },
      }).actionKey,
    ).not.toBe("review_top_programs");
    expect(
      decideFitMapHomeAction({
        sessionId: SESSION_ID,
        status: "failed",
        targetCount: 0,
        nextActionInput: { sessionId: SESSION_ID, status: "failed" },
      }).actionKey,
    ).not.toBe("review_top_programs");
    expect(
      decideFitMapHomeAction({
        sessionId: SESSION_ID,
        status: "pending",
        targetCount: 0,
        nextActionInput: { sessionId: SESSION_ID, status: "pending" },
      }).actionKey,
    ).not.toBe("review_top_programs");
    expect(
      decideFitMapHomeAction({
        sessionId: null,
        status: null,
        targetCount: 0,
      }).destinationRoute,
    ).toMatch(/recruiting-board/);
  });

  it("links a signed-in public board to FitMap without unlocking private profile data", () => {
    const buildRoute = readFileSync(
      path.join(process.cwd(), "src/app/api/recruiting-board/build/route.ts"),
      "utf8",
    );
    const intakeForm = readFileSync(
      path.join(process.cwd(), "src/components/recruiting-board/RecruitingIntakeForm.tsx"),
      "utf8",
    );
    const resultView = readFileSync(
      path.join(process.cwd(), "src/components/football/FootballGamePlanResultView.tsx"),
      "utf8",
    );

    expect(buildRoute).toMatch(/resolveSignedInUserId/);
    expect(buildRoute).toMatch(/authenticatedOwnerUserId: signedInUserId/);
    expect(buildRoute).toMatch(/authenticatedOwner: Boolean\(signedInUserId\)/);
    expect(intakeForm).toMatch(/json\.authenticatedOwner/);
    expect(intakeForm).toMatch(/writeStoredRecruitingSessionId\(json\.sessionId\)/);
    expect(resultView).toMatch(/Public board saved/);
    expect(resultView).toMatch(/Passport, family notes, and Autopilot remain locked/);
  });

  it("does not treat no-film or empty profile as public links that work", () => {
    const noFilm = assessProofLinkReadiness({
      filmStatus: "no-film",
      intake: { filmLinkOptional: "", profileLinkOptional: "" },
    });
    expect(noFilm.filmStatusKnown).toBe(true);
    expect(noFilm.filmLinkWorks).toBe(false);
    expect(noFilm.profileLinkWorks).toBe(false);

    const rawClips = assessProofLinkReadiness({
      filmStatus: "raw-clips",
      intake: { filmLinkOptional: "", profileLinkOptional: "" },
    });
    expect(rawClips.filmLinkExists).toBe(false);
    expect(rawClips.filmLinkWorks).toBe(false);

    const validFilm = assessProofLinkReadiness({
      filmStatus: "highlight-ready",
      intake: { filmLinkOptional: "https://www.youtube.com/watch?v=abc123" },
    });
    expect(validFilm.filmLinkWorks).toBe(true);

    const privateUrl = assessProofLinkReadiness({
      intake: { filmLinkOptional: "http://127.0.0.1/film" },
    });
    expect(privateUrl.filmLinkWorks).toBe(false);

    const invalidUrl = assessProofLinkReadiness({
      intake: { filmLinkOptional: "not-a-url" },
    });
    expect(invalidUrl.filmLinkSyntacticallyValid).toBe(false);
    expect(invalidUrl.filmLinkWorks).toBe(false);

    const validProfile = assessProofLinkReadiness({
      intake: { profileLinkOptional: "https://example.com/athlete" },
    });
    expect(validProfile.profileLinkWorks).toBe(true);

    const stale = assessProofLinkReadiness({
      intake: { filmLinkOptional: "https://example.com/film" },
      filmSourceStale: true,
    });
    expect(stale.filmLinkWorks).toBe(false);
    expect(stale.filmSourceVerified).toBe(false);

    const unreachable = assessProofLinkReadiness({
      intake: { filmLinkOptional: "https://example.com/film" },
      filmSourceUnreachable: true,
    });
    expect(unreachable.filmLinkWorks).toBe(false);

    const checklist = buildReadyToActChecklist({
      sessionId: SESSION_ID,
      status: "completed",
      intake: makeIntake({ filmLinkOptional: "", profileLinkOptional: "" }),
    });
    expect(checklist.find((item) => item.id === "public_film_link")?.met).toBe(false);
    expect(checklist.find((item) => item.id === "public_profile_link")?.met).toBe(false);

    const hubProof = mergeFitMapMissingProof({
      stored: [],
      intake: {
        position: "QB",
        gradYear: "2027",
        currentLevel: "high_school",
        desiredLevels: ["college_fbs"],
        statesRegions: ["TX"],
        filmLinkOptional: "",
        profileLinkOptional: "",
      },
      filmStatus: "no-film",
      athleteId: "claim-athlete",
    });
    expect(hubProof.map((item) => item.proofItem)).toEqual([
      "Public film link",
      "Public athlete profile",
    ]);

    const durableProof = mergeMissingPublicLinkProof({
      stored: [],
      intake: { filmLinkOptional: "", profileLinkOptional: "" },
      athleteId: "claim-athlete",
    });
    expect(durableProof).toHaveLength(2);
    expect(
      mergeMissingPublicLinkProof({
        stored: durableProof,
        intake: { filmLinkOptional: "", profileLinkOptional: "" },
        athleteId: "claim-athlete",
      }),
    ).toHaveLength(2);

    const ownedBoardSource = readFileSync(
      path.join(process.cwd(), "src/lib/recruiting-board/load-owned-board-summary.ts"),
      "utf8",
    );
    expect(ownedBoardSource).toContain("intake_snapshot_json->>'filmLinkOptional'");
    expect(ownedBoardSource).toContain("mergeMissingPublicLinkProof");

    const coldBoardSource = readFileSync(
      path.join(
        process.cwd(),
        "src/lib/recruiting-board/owned-board-first-paint-cold.ts",
      ),
      "utf8",
    );
    const coldGateSource = readFileSync(
      path.join(
        process.cwd(),
        "src/lib/recruiting-board/gate-owned-board-cold-client.ts",
      ),
      "utf8",
    );
    expect(coldBoardSource).toContain(
      "s.intake_snapshot_json->>'filmLinkOptional'",
    );
    expect(coldBoardSource).toContain("mergeMissingPublicLinkProof");
    expect(coldGateSource).toContain("missingProof = input.missingProof ?? []");
    expect(coldGateSource).toContain("missingProof,");
  });

  it("uses public-matcher wording on claim-only surfaces", () => {
    expect(userFacingSourceCopy("public_matcher")).toMatch(/public-source matcher/i);
    expect(userFacingSourceCopy("public_matcher")).not.toMatch(/engine/i);
    const item = buildCollegeFitShortlist({
      targets: [makeTarget()],
      sourceMode: "public_matcher",
    })[0];
    expect(item?.sourceVerification).toMatch(/public registry|public-source matcher/i);
    expect(JSON.stringify(item)).not.toMatch(/Engine verification|Engine: verified|engine ranking/i);
    const provenance = buildTargetProvenance({
      target: makeTarget(),
      sourceMode: "public_matcher",
    });
    expect(provenance.sourceVerification).not.toMatch(/engine/i);
    const related = readFileSync(
      path.join(process.cwd(), "src/lib/fitmap/experience/paths.ts"),
      "utf8",
    );
    expect(related).not.toMatch(/engine list/);
  });

  it("normalizes source dates and never calls stale evidence aligned", () => {
    expect(formatProvenanceDate("2026-08-09")).toBe("2026-08-09");
    expect(formatProvenanceDate("2026-08-09T12:00:00.000Z")).toBe("2026-08-09");
    expect(formatProvenanceDate("")).toBe("Not recorded");
    const staleTarget = makeTarget({
      reviewFlags: ["stale"],
      recheckAfter: "2025-01-01",
    });
    expect(provenanceEvidenceState({ target: staleTarget, verifiedDate: "2025-01-01" })).toBe(
      "stale",
    );
    expect(evidenceQualityMayBeAligned("stale")).toBe(false);
    expect(provenanceEvidenceStateLabel("current")).toBe("Current");
    expect(provenanceEvidenceStateLabel("stale")).toBe("Needs recheck");
    expect(provenanceEvidenceStateLabel("unknown")).toBe("Unknown");
    const programProfileSource = readFileSync(
      path.join(
        process.cwd(),
        "src/components/fitmap/experience/RecruitingFitMapProgram.tsx",
      ),
      "utf8",
    );
    expect(programProfileSource).toContain(
      "provenanceEvidenceStateLabel(provenance.evidenceState)",
    );
    expect(programProfileSource).not.toMatch(
      /label="Verification state"[\s\S]{0,120}lastVerifiedDisplay/,
    );
    expect(
      canDescribeVerifiedCurrent({
        verificationStatus: "verified_current",
        verifiedDate: "",
        evidenceState: "unknown",
      }),
    ).toBe(false);
    const snapshot = evaluateFitMap({
      preferences: emptyPreferenceInput(),
      program: {
        sport: "football",
        officialAthleticsUrl: "https://example.edu/football",
        officialRosterUrl: "https://example.edu/roster",
        verificationStatus: "verified_current",
      },
      boardTarget: {
        targetId: "t1",
        organizationName: "State University",
        sourceUrl: "https://example.edu/football",
        sourceVerification: "verified_current",
        lastVerifiedDate: "2025-01-01",
        stale: true,
      },
    });
    const quality = snapshot.factors.find((row) => row.dimension === "evidence_quality");
    expect(quality?.status).not.toBe("aligned");
  });

  it("deduplicates Compare candidates and seeds saved Compare labels", () => {
    const candidates = collectCompareCandidates({
      sessionId: SESSION_ID,
      boardPrograms: [
        {
          targetId: scopeRecruitingBoardRowId(SESSION_ID, "local-qb-1"),
          organizationId: "cu_prog_state_u",
          organizationName: "State University",
        },
      ],
      footballSaves: [{ institutionPublicKey: "cu_prog_state_u", officialName: "State University" }],
      researchSaves: [{ institutionPublicKey: "cu_prog_state_u", officialName: "State U research" }],
    });
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.badges).toEqual(
      expect.arrayContaining(["best25", "football_shortlist", "research"]),
    );

    const liveAliasCandidates = collectCompareCandidates({
      sessionId: SESSION_ID,
      boardPrograms: [
        {
          targetId: scopeRecruitingBoardRowId(
            SESSION_ID,
            "prog-ipeds-222178-football-men-varsity-24",
          ),
          organizationId: "prog-ipeds-222178-football-men-varsity",
          organizationName: "Abilene Christian University",
        },
      ],
      footballSaves: [
        {
          institutionPublicKey: "ipeds-222178",
          officialName: "Abilene Christian University",
        },
      ],
      researchSaves: [
        {
          institutionPublicKey: "ipeds-222178",
          officialName: "Abilene Christian University",
        },
      ],
    });
    expect(liveAliasCandidates).toHaveLength(1);
    expect(liveAliasCandidates[0]?.badges).toEqual(
      expect.arrayContaining(["best25", "football_shortlist", "research"]),
    );
    const seeded = seedCompareSelection({
      existingIds: [],
      compareLabeledIds: [scopeRecruitingBoardRowId(SESSION_ID, "local-qb-1")],
      candidates,
      max: FITMAP_COMPARE_MAX,
    });
    expect(seeded).toHaveLength(1);
    expect(seeded[0]).toBe(scopeRecruitingBoardRowId(SESSION_ID, "local-qb-1"));
    const capped = seedCompareSelection({
      existingIds: ["a", "b", "c", "d"],
      compareLabeledIds: [],
      candidates,
      max: FITMAP_COMPARE_MAX,
    });
    expect(capped).toHaveLength(3);

    const fitMapExperienceSource = readFileSync(
      path.join(
        process.cwd(),
        "src/components/fitmap/experience/useFitMapExperience.ts",
      ),
      "utf8",
    );
    expect(fitMapExperienceSource).toMatch(/Promise\.allSettled/);
    expect(fitMapExperienceSource).toContain("resourcesLoading");

    const savedOnlyView = buildFitMapCompareView(
      [],
      [candidates[0]!.targetId],
      new Date("2026-09-03T00:00:00.000Z"),
      candidates,
    );
    expect(savedOnlyView.columns).toHaveLength(1);
    expect(savedOnlyView.columns[0]?.organizationName).toBe("State University");
    expect(savedOnlyView.columns[0]?.factors).toEqual({});
  });

  it("joins Scorecard/IPEDS facts onto board evaluations without inventing GPA absence", () => {
    const snapshots = evaluateFitMapForBoard({
      sessionId: SESSION_ID,
      targets: [makeTarget()],
      intake: makeIntake(),
      schoolsByOrganizationId: {
        cu_prog_state_u: {
          city: "Austin",
          state: "TX",
          institutionType: "four_year",
          ownershipControl: "public",
          predominantDegree: "3",
          studentPopulation: 51000,
          campusEnvironment: "city",
          avgNetPrice: 18000,
          completionRate: 0.81,
          retentionRate: 0.9,
          intendedMajors: ["Business"],
          admissionsUrl: "https://example.edu/admissions",
          ipedsUnitid: "228778",
          lastVerifiedAt: "2026-09-01",
        },
      },
    });
    const blob = JSON.stringify(snapshots);
    expect(blob).toMatch(/Austin, TX/);
    expect(blob).toMatch(/Athlete GPA band on this session: 3\.5\+/);
    expect(blob).not.toMatch(/Athlete GPA band is not stored/);
    expect(blob).toMatch(/Published average net price/);
    expect(blob).toMatch(/does not estimate admissions probability/);
    expect(blob).not.toMatch(/scholarship availability|admissions chance|likely to be admitted/i);
  });

  it("uses one recruitingRelevant predicate for coverage, API total, and Browse total", async () => {
    resetMemoryCollegeUniverseStoreForTests();
    const store = createMemoryCollegeUniverseStore();
    const fourYear = await store.upsertInstitution({
      officialName: "State University",
      state: "TX",
      ipedsUnitid: "1001",
      institutionType: "four_year",
      institutionStatus: "current",
    });
    await store.upsertInstitution({
      officialName: "Community College",
      state: "TX",
      ipedsUnitid: "1002",
      institutionType: "two_year",
      institutionStatus: "current",
    });
    await store.upsertInstitution({
      officialName: "Austin Cosmetology College",
      state: "TX",
      ipedsUnitid: "1003",
      institutionType: "less_than_two_year",
      institutionStatus: "current",
    });
    await store.upsertInstitution({
      officialName: "Metro Barber School",
      state: "TX",
      ipedsUnitid: "1004",
      institutionType: "certificate",
      institutionStatus: "current",
    });
    await store.upsertInstitution({
      officialName: "Westside Adult School Branch",
      state: "TX",
      ipedsUnitid: "1005",
      institutionType: "four_year",
      institutionStatus: "current",
    });
    await store.upsertInstitution({
      officialName: "Graduate Only Professional Institute",
      state: "TX",
      ipedsUnitid: "1006",
      institutionType: "four_year",
      predominantDegree: "4",
      studentPopulation: 0,
      institutionStatus: "current",
    });
    await store.upsertInstitution({
      officialName: "Career Certificate Institute",
      state: "TX",
      ipedsUnitid: "1007",
      institutionType: "certificate",
      predominantDegree: "1",
      institutionStatus: "current",
    });
    await store.upsertInstitution({
      officialName: "Closed College",
      state: "TX",
      ipedsUnitid: "1008",
      institutionType: "four_year",
      institutionStatus: "closed",
    });
    await store.upsertInstitution({
      officialName: "Unclassified Adult Branch",
      state: "TX",
      ipedsUnitid: "1009",
      institutionStatus: "current",
    });
    const athleticsOnly = await store.upsertInstitution({
      officialName: "Unclassified Athletic College",
      state: "TX",
      ipedsUnitid: "1010",
      institutionStatus: "current",
    });
    await store.upsertProgram({
      institutionId: athleticsOnly.record.id,
      governingBody: "ncaa",
      sport: "football",
    });

    expect(
      isRecruitingRelevantInstitution(fourYear.record, { hasCollegiateAthletics: false }),
    ).toBe(true);

    const defaultPage = await searchCollegesPage(
      store,
      { includeNonDegreeGranting: false },
      { page: 1, pageSize: 50 },
    );
    const allPage = await searchCollegesPage(
      store,
      { includeNonDegreeGranting: true },
      { page: 1, pageSize: 50 },
    );
    const institutions = await store.listInstitutions();
    const programs = await store.listPrograms();
    const byInst = new Map<string, typeof programs>();
    for (const program of programs) {
      const list = byInst.get(program.institutionId) ?? [];
      list.push(program);
      byInst.set(program.institutionId, list);
    }
    const predicateCount = countRecruitingRelevantInstitutions(institutions, byInst);
    const report = await buildCollegeCoverageReport(store);
    expect(defaultPage.total).toBe(predicateCount);
    expect(report.recruitingRelevantTotal).toBe(predicateCount);
    expect(defaultPage.results.some((row) => /cosmetolog|barber|adult school/i.test(row.officialName))).toBe(
      false,
    );
    expect(defaultPage.results.some((row) => row.officialName === "Graduate Only Professional Institute")).toBe(
      false,
    );
    expect(defaultPage.results.some((row) => row.officialName === "Unclassified Adult Branch")).toBe(
      false,
    );
    expect(defaultPage.results.some((row) => row.officialName === "Unclassified Athletic College")).toBe(
      true,
    );
    expect(allPage.total).toBeGreaterThan(defaultPage.total);
    expect(allPage.results.some((row) => row.officialName === "Austin Cosmetology College")).toBe(
      true,
    );
  });
});
