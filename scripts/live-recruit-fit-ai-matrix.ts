/**
 * Live OpenAI matrix for Recruit Fit Intelligence (preview / local with key).
 * Uses synthetic adult athlete data only. Does not send outreach.
 *
 * Run: npx tsx scripts/live-recruit-fit-ai-matrix.ts
 * Requires: AI_PROVIDER=openai OPENAI_API_KEY=... STRICT_AI_PROVIDER=true
 */
import { resetAIProviderCache, getAIProvider, getAIProviderConfig } from "../src/lib/ai";
import { validateAndRetry } from "../src/lib/ai/structured-output";
import {
  aiAssistOutputSchema,
  buildAssistPrompt,
} from "../src/lib/recruiting-board/message-studio/ai-assist";
import {
  buildAthleteMessageContext,
  buildTargetMessageContext,
} from "../src/lib/recruiting-board/message-studio/context";
import { buildRecruitFitBrief } from "../src/lib/recruiting-board/message-studio/fit-intelligence";
import { buildClaimLedger } from "../src/lib/recruiting-board/message-studio/claim-ledger";
import type { RecruitingTarget } from "../src/lib/recruiting-board/types";

function target(partial: Partial<RecruitingTarget> & Pick<RecruitingTarget, "organizationName" | "opportunityLevel">): RecruitingTarget {
  return {
    id: "t-live",
    athleteId: "synthetic-adult",
    organizationId: "o1",
    bestContactPathType: "recruiting_questionnaire",
    bestContactUrl: "https://example.edu/recruit",
    verificationStatus: "verified",
    contactPriority: "high",
    recheckAfter: "",
    nextAction: "complete_questionnaire",
    warnings: "",
    missingProof: "",
    targetTier: "best",
    targetRank: 1,
    pathwayType: "direct",
    isFallback: false,
    whyThisTarget: partial.whyThisTarget ?? "",
    expansionTier: "nearby_fit",
    fitReason: partial.fitReason ?? "",
    whyRecommended: partial.whyRecommended ?? "",
    riskWarning: "",
    reviewFlags: [],
    ...partial,
  };
}

const cases = [
  {
    name: "D2 WR",
    athlete: {
      athleteId: "syn-d2-wr",
      athleteNameOptional: "Alex Rivera",
      position: "WR",
      gradYear: "2027",
      currentLevel: "HS",
      desiredLevels: ["college_d2"],
      statesRegions: ["CA"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "steady",
      academicGpaOptional: "3.5",
      filmLinkOptional: "https://example.com/film-d2-wr",
      notes: "Prefer Air Raid / West Coast style",
    },
    school: target({
      organizationName: "Bay Ridge State",
      opportunityLevel: "college_d2",
      whyThisTarget: "Verified Division II program in athlete region.",
      fitReason: "Nearby D2 fit with verified questionnaire.",
    }),
  },
  {
    name: "NAIA RB",
    athlete: {
      athleteId: "syn-naia-rb",
      athleteNameOptional: "Sam Brooks",
      position: "RB",
      gradYear: "2026",
      currentLevel: "HS",
      desiredLevels: ["naia"],
      statesRegions: ["TX"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "steady",
      notes: "Focused on player development pathway",
    },
    school: target({
      organizationName: "Prairie NAIA College",
      opportunityLevel: "naia",
      whyThisTarget: "Verified NAIA program emphasizing development.",
      fitReason: "NAIA development pathway match.",
    }),
  },
  {
    name: "CCCAA DB",
    athlete: {
      athleteId: "syn-cccaa-db",
      athleteNameOptional: "Chris Nguyen",
      position: "DB",
      gradYear: "2027",
      currentLevel: "HS",
      desiredLevels: ["cccaa"],
      statesRegions: ["CA"],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "steady",
      notes: "Transfer-path goal after junior college",
    },
    school: target({
      organizationName: "Coast CCCAA",
      opportunityLevel: "cccaa",
      pathwayType: "transfer",
      whyThisTarget: "Verified CCCAA program with transfer pathway notes.",
      fitReason: "CCCAA transfer-path opportunity.",
    }),
  },
  {
    name: "Limited profile",
    athlete: {
      athleteId: "syn-limited",
      position: "LB",
      gradYear: "2028",
      currentLevel: "HS",
      desiredLevels: [],
      statesRegions: [],
      countryPreference: "US",
      footballType: "tackle",
      urgency: "steady",
    },
    school: target({
      organizationName: "Unknown Level College",
      opportunityLevel: "Unknown level",
      whyThisTarget: "",
      fitReason: "",
    }),
  },
];

async function main() {
  resetAIProviderCache();
  const config = getAIProviderConfig();
  if (config.requestedProvider !== "openai" || !config.openaiConfigured) {
    console.error("BLOCKED — REAL AI IS NOT ACTIVE");
    console.error(JSON.stringify(config, null, 2));
    process.exit(1);
  }

  const provider = getAIProvider();
  console.log(
    JSON.stringify(
      {
        provider: provider.providerName,
        model: config.model,
        responsesApi: true,
        strictStructuredOutputs: true,
        storeFalse: true,
      },
      null,
      2,
    ),
  );

  for (const c of cases) {
    const athlete = buildAthleteMessageContext(c.athlete);
    const targetCtx = buildTargetMessageContext(c.school);
    const fit = buildRecruitFitBrief({ athlete, target: targetCtx });
    const prompt = buildAssistPrompt({
      operation: "help_start",
      message: { subject: "", body: "", greeting: "", closing: "" },
      athlete,
      target: targetCtx,
    });
    const result = await validateAndRetry(provider, {
      prompt,
      schema: aiAssistOutputSchema,
      contextSummary: `${c.name}; ${targetCtx.schoolName}`,
      baseConfidence: 0.8,
    });
    const ledger = buildClaimLedger({
      subject: result.output.revisedSubject,
      body: result.output.revisedBody,
      athlete,
      target: targetCtx,
      fit,
    });
    console.log(
      JSON.stringify(
        {
          case: c.name,
          fitTier: fit.fitTier,
          fitConfidence: fit.fitConfidence,
          topReasons: fit.topFitReasons.map((r) => r.explanation),
          insufficient: fit.insufficientEvidenceMessage,
          subject: result.output.revisedSubject,
          bodyPreview: result.output.revisedBody.slice(0, 280),
          blockedClaims: ledger.blockedSentences.length,
          unsupportedClaims: ledger.unsupportedSentences.length,
          model: result.modelName,
        },
        null,
        2,
      ),
    );
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
