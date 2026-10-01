import type { DemoAthleteInput } from "./demo-athlete-input";
import { getAthleteDisplayName, hasMinimumInput } from "./demo-athlete-input";

export interface ReadinessCategory {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  status: "strong" | "progress" | "gap";
  reason: string;
}

export interface ReadinessResult {
  score: number;
  label: string;
  categories: ReadinessCategory[];
  gaps: string[];
  nextSteps: string[];
}

export interface ProofAssetGap {
  id: string;
  label: string;
  priority: "high" | "medium" | "low";
  reason: string;
  present: boolean;
}

export interface MomentumSnapshot {
  performance: { score: number; label: string; signal: string };
  content: { score: number; label: string; signal: string };
  recruiting: { score: number; label: string; signal: string };
  opportunity: { score: number; label: string; signal: string };
  overall: number;
  disclaimer: string;
}

export interface AutopilotDay {
  day: number;
  title: string;
  action: string;
  duration: string;
}

export interface CoachOutreachDraft {
  subject: string;
  body: string;
  disclaimer: string;
  followUpDays: number[];
}

export interface ParentCoachSummary {
  headline: string;
  paragraphs: string[];
  proofHighlights: string[];
  gaps: string[];
  disclaimer: string;
}

export interface RecruiterBoardTier {
  tier: "Reach" | "Fit" | "Developmental" | "Local/Backup";
  schools: { name: string; division: string; note: string }[];
}

const FILM_SCORES: Record<DemoAthleteInput["currentFilmStatus"], number> = {
  "no-film": 0,
  "raw-clips": 40,
  "highlight-ready": 75,
  "full-game-ready": 90,
};

const TRAINING_SCORES: Record<DemoAthleteInput["trainingConsistency"], number> = {
  low: 20,
  building: 55,
  consistent: 85,
};

const SOCIAL_SCORES: Record<DemoAthleteInput["socialContentConsistency"], number> = {
  none: 10,
  inconsistent: 35,
  weekly: 65,
  strong: 85,
};

const RECRUITING_SCORES: Record<DemoAthleteInput["recruitingActivity"], number> = {
  none: 10,
  "made-list": 35,
  "emailed-coaches": 60,
  "getting-replies": 80,
};

const SUPPORT_SCORES: Record<DemoAthleteInput["parentCoachSupport"], number> = {
  unknown: 15,
  "parent-only": 50,
  "coach-only": 55,
  both: 85,
};

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function categoryStatus(score: number, maxScore: number): ReadinessCategory["status"] {
  const pct = maxScore > 0 ? score / maxScore : 0;
  if (pct >= 0.75) return "strong";
  if (pct >= 0.4) return "progress";
  return "gap";
}

export function computeAthletePassportReadiness(input: DemoAthleteInput): ReadinessResult {
  const categories: ReadinessCategory[] = [];
  const gaps: string[] = [];

  const profileScore = input.position.trim() ? 20 : 0;
  if (!input.position.trim()) gaps.push("Add position for passport basics");
  categories.push({
    id: "profile-basics",
    label: "Profile basics",
    score: profileScore,
    maxScore: 20,
    status: categoryStatus(profileScore, 20),
    reason: input.position.trim()
      ? "Position and grad year captured"
      : "Position missing — passport preview is incomplete",
  });

  const sportScore = input.sport ? 15 : 0;
  categories.push({
    id: "sport-clarity",
    label: "Sport / position clarity",
    score: sportScore,
    maxScore: 15,
    status: categoryStatus(sportScore, 15),
    reason: `${input.sport} · ${input.position || "position TBD"}`,
  });

  const filmScore = Math.round((FILM_SCORES[input.currentFilmStatus] / 100) * 25);
  if (input.currentFilmStatus === "no-film") gaps.push("Add highlight or game film proof");
  categories.push({
    id: "film-proof",
    label: "Film / proof available",
    score: filmScore,
    maxScore: 25,
    status: categoryStatus(filmScore, 25),
    reason: filmLabel(input.currentFilmStatus),
  });

  const trainScore = Math.round((TRAINING_SCORES[input.trainingConsistency] / 100) * 20);
  if (input.trainingConsistency === "low") gaps.push("Log training consistency for passport credibility");
  categories.push({
    id: "training",
    label: "Training consistency",
    score: trainScore,
    maxScore: 20,
    status: categoryStatus(trainScore, 20),
    reason: `Training: ${input.trainingConsistency}`,
  });

  const supportScore = Math.round((SUPPORT_SCORES[input.parentCoachSupport] / 100) * 20);
  if (input.parentCoachSupport === "unknown") gaps.push("Clarify parent/coach support team");
  categories.push({
    id: "support",
    label: "Support team clarity",
    score: supportScore,
    maxScore: 20,
    status: categoryStatus(supportScore, 20),
    reason: supportLabel(input.parentCoachSupport),
  });

  const totalScore = clampScore(
    categories.reduce((sum, c) => sum + c.score, 0),
  );

  const nextSteps: string[] = [];
  if (gaps.length > 0) nextSteps.push(`Close top gap: ${gaps[0]}`);
  if (input.currentFilmStatus !== "highlight-ready" && input.currentFilmStatus !== "full-game-ready") {
    nextSteps.push("Prepare a 60–90 second highlight clip for passport proof");
  }
  nextSteps.push("Share parent/coach-safe summary before external outreach");

  return {
    score: totalScore,
    label: "Passport readiness",
    categories,
    gaps,
    nextSteps: nextSteps.slice(0, 3),
  };
}

export function computeRecruitingReadiness(input: DemoAthleteInput): ReadinessResult {
  const categories: ReadinessCategory[] = [];
  const gaps: string[] = [];

  const filmScore = Math.round((FILM_SCORES[input.currentFilmStatus] / 100) * 30);
  if (input.currentFilmStatus === "no-film") gaps.push("Recruiting needs film — start with raw clips");
  categories.push({
    id: "film",
    label: "Film status",
    score: filmScore,
    maxScore: 30,
    status: categoryStatus(filmScore, 30),
    reason: filmLabel(input.currentFilmStatus),
  });

  const levelScore = input.targetLevel !== "Unsure" ? 20 : 5;
  if (input.targetLevel === "Unsure") gaps.push("Pick a target level (FBS, FCS, DII, etc.)");
  categories.push({
    id: "target-level",
    label: "Target level clarity",
    score: levelScore,
    maxScore: 20,
    status: categoryStatus(levelScore, 20),
    reason: input.targetLevel === "Unsure" ? "Target level not set" : `Targeting ${input.targetLevel}`,
  });

  const gpaScore = input.gpa !== undefined && input.gpa > 0 ? 15 : 0;
  if (!input.gpa) gaps.push("Add GPA snapshot for academic fit conversations");
  categories.push({
    id: "gpa",
    label: "GPA provided",
    score: gpaScore,
    maxScore: 15,
    status: categoryStatus(gpaScore, 15),
    reason: input.gpa ? `GPA ${input.gpa} on file` : "GPA not provided",
  });

  const outreachScore = Math.round((RECRUITING_SCORES[input.recruitingActivity] / 100) * 20);
  if (input.recruitingActivity === "none") gaps.push("Start a target school list this week");
  categories.push({
    id: "outreach",
    label: "Outreach activity",
    score: outreachScore,
    maxScore: 20,
    status: categoryStatus(outreachScore, 20),
    reason: recruitingLabel(input.recruitingActivity),
  });

  const supportScore = Math.round((SUPPORT_SCORES[input.parentCoachSupport] / 100) * 15);
  categories.push({
    id: "support",
    label: "Parent/coach support",
    score: supportScore,
    maxScore: 15,
    status: categoryStatus(supportScore, 15),
    reason: supportLabel(input.parentCoachSupport),
  });

  const totalScore = clampScore(categories.reduce((sum, c) => sum + c.score, 0));

  return {
    score: totalScore,
    label: "Recruiting-readiness check",
    categories,
    gaps,
    nextSteps: [
      gaps[0] ?? "Draft intro message for 3 fit schools",
      "Review fictional sample board — replace with your real targets",
      "Human-review every outreach draft before sending",
    ],
  };
}

export function computeSponsorReadiness(input: DemoAthleteInput): ReadinessResult {
  const categories: ReadinessCategory[] = [];
  const gaps: string[] = [];

  const storyScore = input.primaryGoal.trim() ? 20 : 5;
  if (!input.primaryGoal.trim()) gaps.push("Write a one-sentence athlete story / primary goal");
  categories.push({
    id: "story",
    label: "Story clarity",
    score: storyScore,
    maxScore: 20,
    status: categoryStatus(storyScore, 20),
    reason: input.primaryGoal.trim() ? "Primary goal captured" : "Story not defined",
  });

  const contentScore = Math.round((SOCIAL_SCORES[input.socialContentConsistency] / 100) * 25);
  if (input.socialContentConsistency === "none") gaps.push("Start weekly content habit for sponsor visibility");
  categories.push({
    id: "content",
    label: "Content consistency",
    score: contentScore,
    maxScore: 25,
    status: categoryStatus(contentScore, 25),
    reason: `Content: ${input.socialContentConsistency}`,
  });

  const proofScore = Math.round((FILM_SCORES[input.currentFilmStatus] / 100) * 25);
  categories.push({
    id: "proof",
    label: "Proof assets",
    score: proofScore,
    maxScore: 25,
    status: categoryStatus(proofScore, 25),
    reason: filmLabel(input.currentFilmStatus),
  });

  const trainScore = Math.round((TRAINING_SCORES[input.trainingConsistency] / 100) * 15);
  categories.push({
    id: "professionalism",
    label: "Professionalism signals",
    score: trainScore,
    maxScore: 15,
    status: categoryStatus(trainScore, 15),
    reason: `Training discipline: ${input.trainingConsistency}`,
  });

  const audienceScore = Math.round((SOCIAL_SCORES[input.socialContentConsistency] / 100) * 15);
  categories.push({
    id: "audience",
    label: "Audience / content habit",
    score: audienceScore,
    maxScore: 15,
    status: categoryStatus(audienceScore, 15),
    reason: `Posting habit: ${input.socialContentConsistency}`,
  });

  const totalScore = clampScore(categories.reduce((sum, c) => sum + c.score, 0));

  return {
    score: totalScore,
    label: "Sponsor-readiness check",
    categories,
    gaps,
    nextSteps: [
      "Document proof assets — no deal promises",
      "Build a parent-safe brand story summary",
      "Review sponsor fit only after proof checklist improves",
    ],
  };
}

export function computeProofAssetGaps(input: DemoAthleteInput): ProofAssetGap[] {
  const assets: ProofAssetGap[] = [
    {
      id: "highlight-film",
      label: "Highlight film",
      priority: "high",
      reason: "Coaches scan short proof first",
      present:
        input.currentFilmStatus === "highlight-ready" ||
        input.currentFilmStatus === "full-game-ready",
    },
    {
      id: "full-game-film",
      label: "Full-game film",
      priority: "medium",
      reason: "Validates in-game effort and role",
      present: input.currentFilmStatus === "full-game-ready",
    },
    {
      id: "measurables",
      label: "Verified measurables",
      priority: "high",
      reason: "Height, weight, and timed drills help fit conversations",
      present: !!(input.height?.trim() && input.weight?.trim()),
    },
    {
      id: "gpa",
      label: "GPA / academic snapshot",
      priority: "medium",
      reason: "Academic fit matters for target level",
      present: input.gpa !== undefined && input.gpa > 0,
    },
    {
      id: "coach-reference",
      label: "Coach reference",
      priority: "medium",
      reason: "HS or club coach context builds trust",
      present:
        input.parentCoachSupport === "coach-only" || input.parentCoachSupport === "both",
    },
    {
      id: "training-clips",
      label: "Training clips",
      priority: "medium",
      reason: "Shows work ethic between games",
      present:
        input.trainingConsistency === "building" || input.trainingConsistency === "consistent",
    },
    {
      id: "bio-story",
      label: "Athlete bio / story",
      priority: "high",
      reason: "One clear story helps parents and coaches share",
      present: input.primaryGoal.trim().length > 10,
    },
    {
      id: "social-links",
      label: "Social / content links",
      priority: "low",
      reason: "Optional visibility layer — not required to start",
      present:
        input.socialContentConsistency === "weekly" ||
        input.socialContentConsistency === "strong",
    },
    {
      id: "parent-support",
      label: "Parent / guardian support",
      priority: "high",
      reason: "Family alignment keeps outreach safe",
      present:
        input.parentCoachSupport === "parent-only" || input.parentCoachSupport === "both",
    },
    {
      id: "target-school-list",
      label: "Target school list",
      priority: "high",
      reason: "Recruiting needs a written starting list",
      present: input.recruitingActivity !== "none",
    },
  ];

  return assets;
}

export function computeMomentumSnapshot(input: DemoAthleteInput): MomentumSnapshot {
  const performance = clampScore(TRAINING_SCORES[input.trainingConsistency]);
  const content = clampScore(SOCIAL_SCORES[input.socialContentConsistency]);
  const recruiting = clampScore(
    (FILM_SCORES[input.currentFilmStatus] + RECRUITING_SCORES[input.recruitingActivity]) / 2,
  );
  const opportunity = clampScore(
    (SUPPORT_SCORES[input.parentCoachSupport] +
      (input.targetLevel !== "Unsure" ? 70 : 30)) /
      2,
  );
  const overall = clampScore((performance + content + recruiting + opportunity) / 4);

  return {
    performance: {
      score: performance,
      label: "Performance Momentum",
      signal: `Training: ${input.trainingConsistency}`,
    },
    content: {
      score: content,
      label: "Content Momentum",
      signal: `Content habit: ${input.socialContentConsistency}`,
    },
    recruiting: {
      score: recruiting,
      label: "Recruiting Momentum",
      signal: `${filmLabel(input.currentFilmStatus)} · ${recruitingLabel(input.recruitingActivity)}`,
    },
    opportunity: {
      score: opportunity,
      label: "Opportunity Momentum",
      signal: `${supportLabel(input.parentCoachSupport)} · ${input.targetLevel} target`,
    },
    overall,
    disclaimer: "Momentum reflects documented activity signals — not outcome guarantees.",
  };
}

export function createParentCoachSummary(input: DemoAthleteInput): ParentCoachSummary {
  const name = getAthleteDisplayName(input);
  const passport = computeAthletePassportReadiness(input);
  const gaps = computeProofAssetGaps(input)
    .filter((g) => !g.present)
    .map((g) => g.label);

  const highlights: string[] = [];
  if (input.position) highlights.push(`${input.position} · Class of ${input.graduationYear}`);
  if (input.primaryGoal) highlights.push(`Goal: ${input.primaryGoal}`);
  if (input.currentFilmStatus !== "no-film") highlights.push(`Film: ${filmLabel(input.currentFilmStatus)}`);
  if (input.gpa) highlights.push(`GPA snapshot: ${input.gpa}`);

  return {
    headline: `${name} — Athlete Houze passport snapshot (demo)`,
    paragraphs: [
      `${name} is building organized proof for ${input.sport} recruiting and development. Passport readiness score: ${passport.score}/100 based on entered details — not a scholarship or offer prediction.`,
      `Current focus: ${input.primaryGoal || "Define a primary goal to unlock clearer next steps."} Support team: ${supportLabel(input.parentCoachSupport)}.`,
      "This summary is parent/coach-safe and draft-only. Human review required before any external outreach.",
    ],
    proofHighlights: highlights.length > 0 ? highlights : ["Add position and goal to generate highlights"],
    gaps: gaps.slice(0, 5),
    disclaimer: "Momentum, not magic. No guarantees. Demo output only.",
  };
}

export function createSevenDayAutopilotPlan(input: DemoAthleteInput): AutopilotDay[] {
  const gaps = computeProofAssetGaps(input).filter((g) => !g.present);
  const topGap = gaps[0]?.label ?? "proof asset";

  const days: AutopilotDay[] = [
    {
      day: 1,
      title: "Capture basics",
      action: `Confirm position (${input.position || "add position"}), grad year, and primary goal in passport.`,
      duration: "15 min",
    },
    {
      day: 2,
      title: "Film sprint",
      action:
        input.currentFilmStatus === "no-film"
          ? "Record 5–8 raw reps or one full play sequence for proof."
          : "Organize best 3 clips into a highlight folder — no editing perfection required.",
      duration: "30 min",
    },
    {
      day: 3,
      title: "Proof checklist",
      action: `Close gap: ${topGap}. Add measurables or academic snapshot if missing.`,
      duration: "20 min",
    },
    {
      day: 4,
      title: "Target board starter",
      action: `List 8–12 ${input.targetLevel !== "Unsure" ? input.targetLevel : "fit"} schools — use Recruiting Board for live workflow; Demo contact tools show the fictional sample board.`,
      duration: "25 min",
    },
    {
      day: 5,
      title: "Draft outreach",
      action: "Generate coach intro draft. Human-review only — no auto-send.",
      duration: "20 min",
    },
    {
      day: 6,
      title: "Parent/coach review",
      action: "Share parent/coach-safe summary. Confirm language has no outcome guarantees.",
      duration: "15 min",
    },
    {
      day: 7,
      title: "Follow-up prep",
      action: "Schedule follow-up checklist for day 10 and day 17 — draft-only reminders.",
      duration: "10 min",
    },
  ];

  return days;
}

export function createCoachOutreachDraft(input: DemoAthleteInput): CoachOutreachDraft {
  const name = getAthleteDisplayName(input);
  const region = input.region?.trim() || "our region";
  const measurables =
    input.height && input.weight
      ? `${input.height}, ${input.weight} lbs`
      : "measurables available upon request";

  const subject = `Intro — ${name}, ${input.position || "athlete"}, Class of ${input.graduationYear}`;

  const body = [
    `Coach,`,
    ``,
    `My name is ${name}. I am a Class of ${input.graduationYear} ${input.position || "prospect"} from ${region} interested in ${input.targetLevel !== "Unsure" ? input.targetLevel : "college"} programs that fit my role.`,
    ``,
    `Primary goal: ${input.primaryGoal || "[add your goal]"}.`,
    `Film status: ${filmLabel(input.currentFilmStatus)}.`,
    `Measurables: ${measurables}.`,
    input.gpa ? `GPA: ${input.gpa}.` : `Academic snapshot: available upon request.`,
    ``,
    `I would appreciate guidance on the best way to share film and learn about your program. This message is a draft for human review — not sent automatically.`,
    ``,
    `Thank you for your time,`,
    `${name}`,
    `(Parent/coach cc recommended for minors)`,
  ].join("\n");

  return {
    subject,
    body,
    disclaimer:
      "Draft-only outreach. Human-reviewed. No email is sent. No recruiting or offer promises.",
    followUpDays: [3, 10, 17],
  };
}

export function createRecruiterTargetBoard(input: DemoAthleteInput): {
  suggestedLevel: string;
  tiers: RecruiterBoardTier[];
  stages: { id: string; label: string; status: "done" | "active" | "pending" }[];
  missingProof: string[];
} {
  const level =
    input.targetLevel !== "Unsure"
      ? input.targetLevel
      : input.gpa && input.gpa >= 3.5
        ? "FCS"
        : "DII";

  const tiers: RecruiterBoardTier[] = [
    {
      tier: "Reach",
      schools: [
        { name: "Summit State University", division: "FBS (fictional)", note: "Higher competition — needs highlight-ready film" },
        { name: "Cedar Ridge College", division: "FCS (fictional)", note: "Strong program — verify measurables" },
      ],
    },
    {
      tier: "Fit",
      schools: [
        { name: "North Valley University", division: "FCS (fictional)", note: "Role fit for " + (input.position || "your position") },
        { name: "Riverside State College", division: input.targetLevel !== "Unsure" ? input.targetLevel : "FCS (fictional)", note: "Balanced academics + athletics" },
      ],
    },
    {
      tier: "Developmental",
      schools: [
        { name: "Lakeview Technical Institute", division: "NAIA (fictional)", note: "Playing time development path" },
        { name: "Prairie View College", division: "DII (fictional)", note: "Build proof then reassess" },
      ],
    },
    {
      tier: "Local/Backup",
      schools: [
        { name: "Metro Junior College", division: "JUCO (fictional)", note: "Local option · development route" },
        { name: "Regional Community College", division: "JUCO (fictional)", note: "Backup plan — stay recruiting active" },
      ],
    },
  ];

  const filmReady =
    input.currentFilmStatus === "highlight-ready" ||
    input.currentFilmStatus === "full-game-ready";

  const stages = [
    { id: "profile", label: "Build profile", status: hasMinimumInput(input) ? ("done" as const) : ("active" as const) },
    { id: "film", label: "Prepare film", status: filmReady ? ("done" as const) : ("active" as const) },
    { id: "schools", label: "Identify schools", status: input.recruitingActivity !== "none" ? ("done" as const) : ("pending" as const) },
    { id: "message", label: "Draft message", status: "pending" as const },
    { id: "followup", label: "Follow up", status: "pending" as const },
  ];

  const missingProof = computeProofAssetGaps(input)
    .filter((g) => !g.present && (g.priority === "high" || g.priority === "medium"))
    .map((g) => g.label);

  return {
    suggestedLevel: level,
    tiers,
    stages,
    missingProof,
  };
}

function filmLabel(status: DemoAthleteInput["currentFilmStatus"]): string {
  const map: Record<DemoAthleteInput["currentFilmStatus"], string> = {
    "no-film": "No film yet",
    "raw-clips": "Raw clips available",
    "highlight-ready": "Highlight ready",
    "full-game-ready": "Full game ready",
  };
  return map[status];
}

function recruitingLabel(status: DemoAthleteInput["recruitingActivity"]): string {
  const map: Record<DemoAthleteInput["recruitingActivity"], string> = {
    none: "No recruiting activity yet",
    "made-list": "Target list started",
    "emailed-coaches": "Emailed coaches (draft-reviewed)",
    "getting-replies": "Getting some replies",
  };
  return map[status];
}

function supportLabel(status: DemoAthleteInput["parentCoachSupport"]): string {
  const map: Record<DemoAthleteInput["parentCoachSupport"], string> = {
    unknown: "Support team unclear",
    "parent-only": "Parent support confirmed",
    "coach-only": "Coach support confirmed",
    both: "Parent and coach support",
  };
  return map[status];
}
