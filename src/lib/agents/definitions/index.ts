import { z } from "zod";
import type { AgentDefinition, AgentResult } from "../types";
import { baseAgentInputSchema } from "@/lib/validators/agent-input";

function stubResult<T>(output: T, confidence = 0.85, reasoning?: string): AgentResult<T> {
  return { output, confidenceScore: confidence, reasoning };
}

// --- Performance Diagnosis ---
export const performanceDiagnosisOutputSchema = z.object({
  primaryWeakness: z.string(),
  primaryStrength: z.string(),
  focusAreas: z.array(z.string()),
  diagnosisSummary: z.string(),
});

export const performanceDiagnosisAgent: AgentDefinition<
  z.infer<typeof baseAgentInputSchema>,
  z.infer<typeof performanceDiagnosisOutputSchema>
> = {
  id: "performance-diagnosis",
  name: "Performance Diagnosis Agent",
  purpose: "Diagnose performance gaps and strengths from athlete graph data.",
  requiredInputs: ["athleteId", "movementMetrics", "gamespeedScores"],
  expectedOutputs: ["primaryWeakness", "primaryStrength", "focusAreas", "diagnosisSummary"],
  inputSchema: baseAgentInputSchema,
  outputSchema: performanceDiagnosisOutputSchema,
  promptTemplate: (input, graph) =>
    `Diagnose ${graph.displayName}'s performance. Weaknesses: ${graph.weaknesses.join(", ")}. Strengths: ${graph.strengths.join(", ")}. Athlete ID: ${input.athleteId}`,
  requiresHumanReview: false,
  async run(_input, ctx) {
    // TODO: OpenAI integration — replace stub with LLM call using promptTemplate
    const { graph } = ctx;
    return stubResult({
      primaryWeakness: graph.weaknesses[0] ?? "Unknown weakness",
      primaryStrength: graph.strengths[0] ?? "Unknown strength",
      focusAreas: graph.weaknesses,
      diagnosisSummary: `Primary limiter is ${graph.weaknesses[0]}; ${graph.strengths[0]} remains the differentiator for ${graph.archetype}.`,
    }, 0.86);
  },
};

// --- Training Prescription ---
export const trainingPrescriptionOutputSchema = z.object({
  trainingMission: z.string(),
  trainingWhy: z.string(),
  durationMinutes: z.number(),
  drills: z.array(z.string()),
});

export const trainingPrescriptionAgent: AgentDefinition = {
  id: "training-prescription",
  name: "Training Prescription Agent",
  purpose: "Prescribe today's training mission based on diagnosis.",
  requiredInputs: ["athleteId", "diagnosis"],
  expectedOutputs: ["trainingMission", "trainingWhy", "durationMinutes", "drills"],
  inputSchema: baseAgentInputSchema,
  outputSchema: trainingPrescriptionOutputSchema,
  promptTemplate: (_input, graph) =>
    `Prescribe training for ${graph.displayName} targeting ${graph.weaknesses.join(", ")}.`,
  requiresHumanReview: false,
  async run(_input, ctx) {
    // TODO: OpenAI integration
    const { graph } = ctx;
    return stubResult({
      trainingMission: "Release drill + first-step angle work",
      trainingWhy: `Improves top-of-route separation — critical for ${graph.archetype} role in spread/RPO systems.`,
      durationMinutes: 45,
      drills: ["Release rep series", "First-step angle cones", "Slot break acceleration"],
    }, 0.88);
  },
};

// --- Play Style Identity ---
export const playStyleIdentityOutputSchema = z.object({
  playStyleFit: z.string(),
  identityTags: z.array(z.string()),
});

export const playStyleIdentityAgent: AgentDefinition = {
  id: "play-style-identity",
  name: "Play-Style Identity Agent",
  purpose: "Connect training and content to play-style identity.",
  requiredInputs: ["athleteId", "archetype"],
  expectedOutputs: ["playStyleFit", "identityTags"],
  inputSchema: baseAgentInputSchema,
  outputSchema: playStyleIdentityOutputSchema,
  promptTemplate: (_input, graph) =>
    `Explain play-style fit for ${graph.archetype} in ${graph.targetOffenseStyles.join("/")} offenses.`,
  requiresHumanReview: false,
  async run(_input, ctx) {
    // TODO: OpenAI integration
    const { graph } = ctx;
    return stubResult({
      playStyleFit:
        "Spread/RPO tempo — quick breaks, contested catches, and YAC translate directly to slot usage.",
      identityTags: [graph.archetype, graph.brandLane, ...graph.targetOffenseStyles],
    }, 0.84);
  },
};

// --- School Fit Scout ---
export const schoolFitScoutOutputSchema = z.object({
  topSchool: z.string(),
  fitReason: z.string(),
  fitScore: z.number(),
});

export const schoolFitScoutAgent: AgentDefinition = {
  id: "school-fit-scout",
  name: "School-Fit Scout Agent",
  purpose: "Evaluate recruiting target school fit.",
  requiredInputs: ["athleteId", "recruitingTargets"],
  expectedOutputs: ["topSchool", "fitReason", "fitScore"],
  inputSchema: baseAgentInputSchema,
  outputSchema: schoolFitScoutOutputSchema,
  promptTemplate: (_input, graph) =>
    `Scout school fit for ${graph.displayName} across ${graph.targetSchoolNames.join(", ")}.`,
  requiresHumanReview: false,
  async run(_input, ctx) {
    // TODO: OpenAI integration
    const target = ctx.graph.topRecruitingTarget;
    return stubResult({
      topSchool: target?.schoolName ?? "University of Oregon",
      fitReason: "Spread tempo offense maximizes slot/YAC skill set",
      fitScore: target?.fitScore ?? 88,
    }, 0.82);
  },
};

// --- Recruiting Outreach ---
export const recruitingOutreachOutputSchema = z.object({
  recruitingMessageDraft: z.string(),
  targetSchool: z.string(),
  coachRole: z.string(),
});

export const recruitingOutreachAgent: AgentDefinition = {
  id: "recruiting-outreach",
  name: "Recruiting Outreach Agent",
  purpose: "Draft personalized coach outreach messages.",
  requiredInputs: ["athleteId", "schoolFit", "playStyle"],
  expectedOutputs: ["recruitingMessageDraft", "targetSchool", "coachRole"],
  inputSchema: baseAgentInputSchema,
  outputSchema: recruitingOutreachOutputSchema,
  promptTemplate: (_input, graph) =>
    `Draft recruiting message for ${graph.displayName} to top spread offense target.`,
  requiresHumanReview: true,
  async run(_input, ctx) {
    // TODO: OpenAI integration
    const { graph } = ctx;
    const target = graph.topRecruitingTarget;
    return stubResult({
      recruitingMessageDraft: `Coach ${target?.coachName ?? "Rivera"} — I'm ${graph.displayName} (${graph.gradYear} WR). I run a slot/YAC role in a spread/RPO system and I'm focused on release detail and contested catch toughness. Would love to share my latest training cut and spring schedule.`,
      targetSchool: target?.schoolName ?? "University of Oregon",
      coachRole: target?.coachRole ?? "Wide Receivers GA",
    }, 0.79);
  },
};

// --- Content Director ---
export const contentDirectorOutputSchema = z.object({
  captureTask: z.string(),
  suggestedHook: z.string(),
  platform: z.string(),
  format: z.string(),
});

export const contentDirectorAgent: AgentDefinition = {
  id: "content-director",
  name: "Content Director Agent",
  purpose: "Direct content capture tasks aligned with brand and training.",
  requiredInputs: ["athleteId", "trainingMission", "brandLane"],
  expectedOutputs: ["captureTask", "suggestedHook", "platform", "format"],
  inputSchema: baseAgentInputSchema,
  outputSchema: contentDirectorOutputSchema,
  promptTemplate: (_input, graph) =>
    `Direct content capture for ${graph.displayName} — brand: ${graph.brandLane}.`,
  requiresHumanReview: true,
  async run(_input, ctx) {
    // TODO: OpenAI integration
    const { graph } = ctx;
    return stubResult({
      captureTask: `Film release rep + angle drill; 15s vertical for ${graph.brandLane}`,
      suggestedHook: `${graph.brandLane}: Detail beats hype — slot reps that translate`,
      platform: "instagram",
      format: "reel",
    }, 0.83);
  },
};

// --- Editing Agent ---
export const editingAgentOutputSchema = z.object({
  suggestedCaption: z.string(),
  hashtags: z.array(z.string()),
});

export const editingAgent: AgentDefinition = {
  id: "editing-agent",
  name: "Editing Agent",
  purpose: "Polish captions and post copy for brand consistency.",
  requiredInputs: ["athleteId", "hook", "brandLane"],
  expectedOutputs: ["suggestedCaption", "hashtags"],
  inputSchema: baseAgentInputSchema,
  outputSchema: editingAgentOutputSchema,
  promptTemplate: (_input, graph) =>
    `Edit caption for ${graph.displayName} in voice: ${graph.brandLane}.`,
  requiresHumanReview: true,
  async run(_input, ctx) {
    // TODO: OpenAI integration
    const { graph } = ctx;
    return stubResult({
      suggestedCaption: `${graph.brandLane}: Release, angle, finish. Underdog technician mode — one rep sharper than yesterday. #SlotWR #2027`,
      hashtags: ["SlotWR", "2027", "UnderdogTechnician", "SpreadOffense"],
    }, 0.81);
  },
};

// --- Growth Agent ---
export const growthAgentOutputSchema = z.object({
  audienceAction: z.string(),
  growthFocus: z.string(),
});

export const growthAgent: AgentDefinition = {
  id: "growth-agent",
  name: "Growth Agent",
  purpose: "Recommend audience growth actions.",
  requiredInputs: ["athleteId", "socialMetrics"],
  expectedOutputs: ["audienceAction", "growthFocus"],
  inputSchema: baseAgentInputSchema,
  outputSchema: growthAgentOutputSchema,
  promptTemplate: (_input, graph) =>
    `Recommend growth actions for ${graph.displayName}. Goals: ${graph.goals.join(", ")}.`,
  requiresHumanReview: false,
  async run(_input, ctx) {
    // TODO: OpenAI integration
    const { graph } = ctx;
    return stubResult({
      audienceAction: `Post training reel with hook-first caption for ${graph.displayName}; reply to 5 recruiting comments`,
      growthFocus: `Followers and recruiting attention via ${graph.brandLane} content`,
    }, 0.77);
  },
};

// --- Sponsor Fit ---
export const sponsorFitOutputSchema = z.object({
  sponsorReadinessStep: z.string(),
  topCategory: z.string(),
  readinessScore: z.number(),
});

export const sponsorFitAgent: AgentDefinition = {
  id: "sponsor-fit",
  name: "Sponsor-Fit Agent",
  purpose: "Identify sponsor readiness next steps.",
  requiredInputs: ["athleteId", "opportunityScores"],
  expectedOutputs: ["sponsorReadinessStep", "topCategory", "readinessScore"],
  inputSchema: baseAgentInputSchema,
  outputSchema: sponsorFitOutputSchema,
  promptTemplate: (_input, graph) =>
    `Evaluate sponsor readiness for categories: ${graph.sponsorFitCategories.join(", ")}.`,
  requiresHumanReview: false,
  async run(_input, ctx) {
    // TODO: OpenAI integration
    const { graph } = ctx;
    const topCategory = graph.sponsorFitCategories[0] ?? "recovery";
    return stubResult({
      sponsorReadinessStep: `Log 2 recovery sessions this week to unlock ${topCategory} brand category`,
      topCategory,
      readinessScore: 62,
    }, 0.8);
  },
};

// --- NIL Deal Operator ---
export const nilDealOperatorOutputSchema = z.object({
  campaignReadiness: z.string(),
  nextDeliverable: z.string(),
});

export const nilDealOperatorAgent: AgentDefinition = {
  id: "nil-deal-operator",
  name: "NIL Deal Operator Agent",
  purpose: "Assess campaign readiness and next deliverables.",
  requiredInputs: ["athleteId", "campaigns"],
  expectedOutputs: ["campaignReadiness", "nextDeliverable"],
  inputSchema: baseAgentInputSchema,
  outputSchema: nilDealOperatorOutputSchema,
  promptTemplate: (_input, graph) =>
    `Assess NIL campaign readiness for ${graph.displayName}.`,
  requiresHumanReview: true,
  async run(_input, ctx) {
    // TODO: OpenAI integration
    const { graph } = ctx;
    return stubResult({
      campaignReadiness: `${graph.displayName}: training gear demo campaign in draft — needs 1 reel deliverable`,
      nextDeliverable: "1x Instagram Reel — training day",
    }, 0.75);
  },
};

// --- Alumni Impact ---
export const alumniImpactOutputSchema = z.object({
  unlockCondition: z.string(),
  impactSummary: z.string(),
});

export const alumniImpactAgent: AgentDefinition = {
  id: "alumni-impact",
  name: "Alumni Impact Agent",
  purpose: "Surface alumni fund unlock conditions and impact.",
  requiredInputs: ["athleteId", "alumniFunds"],
  expectedOutputs: ["unlockCondition", "impactSummary"],
  inputSchema: baseAgentInputSchema,
  outputSchema: alumniImpactOutputSchema,
  promptTemplate: (_input, graph) =>
    `Summarize alumni impact opportunities for ${graph.displayName}.`,
  requiresHumanReview: false,
  async run(_input, ctx) {
    // TODO: OpenAI integration
    return stubResult({
      unlockCondition: ctx.graph.topOpportunityUnlock ?? "Complete 4 training sessions in 2 weeks for alumni credits",
      impactSummary: "Alumni fund rewards consistent training and community visibility",
    }, 0.78);
  },
};

// --- Parent Confidence ---
export const parentConfidenceOutputSchema = z.object({
  parentSummary: z.string(),
  talkingPoints: z.array(z.string()),
  safetyNote: z.string(),
});

export const parentConfidenceAgent: AgentDefinition = {
  id: "parent-confidence",
  name: "Parent Confidence Agent",
  purpose: "Generate parent-facing summaries and talking points.",
  requiredInputs: ["athleteId", "weeklyActivity"],
  expectedOutputs: ["parentSummary", "talkingPoints", "safetyNote"],
  inputSchema: baseAgentInputSchema,
  outputSchema: parentConfidenceOutputSchema,
  promptTemplate: (_input, graph) =>
    `Write parent summary for ${graph.displayName}'s week.`,
  requiresHumanReview: false,
  async run(_input, ctx) {
    // TODO: OpenAI integration
    const { graph } = ctx;
    return stubResult({
      parentSummary: `${graph.displayName} is progressing on release technique and recruiting outreach. Training consistency is strong; separation work remains the focus area this week.`,
      talkingPoints: [
        "Training plan targets route separation — measurable weekly progress",
        "Recruiting outreach draft ready for review before sending",
        "Content strategy supports brand without overexposure",
      ],
      safetyNote: "Recovery logged; no overload flags this week.",
    }, 0.87);
  },
};

// --- Houze GM ---
export const houzeGmOutputSchema = z.object({
  orchestrationSummary: z.string(),
  priorityOrder: z.array(z.string()),
});

export const houzeGmAgent: AgentDefinition = {
  id: "houze-gm",
  name: "Houze GM Agent",
  purpose: "Orchestrate daily Autopilot Plan across all agents.",
  requiredInputs: ["athleteId", "athleteGraph"],
  expectedOutputs: ["orchestrationSummary", "priorityOrder"],
  inputSchema: baseAgentInputSchema,
  outputSchema: houzeGmOutputSchema,
  promptTemplate: (_input, graph) =>
    `Orchestrate daily autopilot for ${graph.displayName}.`,
  requiresHumanReview: false,
  async run(_input, ctx) {
    // TODO: OpenAI integration
    const { graph } = ctx;
    return stubResult({
      orchestrationSummary: `Daily plan for ${graph.displayName}: train separation → capture content → recruiting outreach → sponsor readiness.`,
      priorityOrder: [
        "training-prescription",
        "content-director",
        "recruiting-outreach",
        "sponsor-fit",
        "parent-confidence",
      ],
    }, 0.9);
  },
};

export const allAgents = [
  houzeGmAgent,
  performanceDiagnosisAgent,
  trainingPrescriptionAgent,
  playStyleIdentityAgent,
  schoolFitScoutAgent,
  recruitingOutreachAgent,
  contentDirectorAgent,
  editingAgent,
  growthAgent,
  sponsorFitAgent,
  nilDealOperatorAgent,
  alumniImpactAgent,
  parentConfidenceAgent,
] as const;
