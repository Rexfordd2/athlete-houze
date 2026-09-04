import type { TimelineBucketId } from "./types";

export type PhaseLabel = "Now" | "Near-Term" | "Future";

export interface MindMapPosition {
  angle: number;
  ring?: 1 | 2;
}

export interface UserJourneyNode {
  id: string;
  label: string;
  summary: string;
  icon: string;
  modules?: string[];
}

export interface DataFlowNode {
  id: string;
  label: string;
  summary: string;
  moduleIds?: string[];
}

export interface DataFlowEdge {
  from: string;
  to: string;
}

export interface VisualStakeholder {
  id: string;
  role: string;
  shortLabel: string;
  entry: string;
  benefit: string;
  icon: string;
  moduleIds: string[];
  angle: number;
}

export interface RoadmapItem {
  id: string;
  label: string;
  moduleId?: string;
  phase: TimelineBucketId;
}

/** Polar layout — angle in degrees, 0 = top */
export const MIND_MAP_LAYOUT: Record<string, MindMapPosition> = {
  "command-center": { angle: 0, ring: 1 },
  "monster-mastery": { angle: 26, ring: 1 },
  vanta: { angle: 52, ring: 1 },
  gamespeed: { angle: 78, ring: 1 },
  "secrets-athleticism": { angle: 103, ring: 1 },
  "rex-recovery": { angle: 128, ring: 1 },
  nilroster: { angle: 154, ring: 1 },
  "nil-base": { angle: 180, ring: 2 },
  "iron-grid": { angle: 206, ring: 2 },
  "alumni-impact": { angle: 231, ring: 2 },
  "houze-wallet": { angle: 257, ring: 2 },
  fitmap: { angle: 282, ring: 1 },
  "recruiter-map": { angle: 308, ring: 1 },
  "demand-crm": { angle: 334, ring: 1 },
};

export const USER_JOURNEY_FLOW: UserJourneyNode[] = [
  {
    id: "discover",
    label: "Discover",
    summary: "Find Athlete Houze through school, club, or pilot.",
    icon: "◎",
    modules: ["Recruiting Board"],
  },
  {
    id: "join",
    label: "Join",
    summary: "Onboard with role-aware setup — athlete, parent, or coach.",
    icon: "⊕",
    modules: ["Athlete Houze Command Center"],
  },
  {
    id: "assess",
    label: "Assess",
    summary: "Capture training, movement, and readiness signals.",
    icon: "◈",
    modules: ["Vanta", "GameSpeed", "Monster Mastery"],
  },
  {
    id: "graph",
    label: "Build Graph",
    summary: "Organize proof into a living Athlete Graph.",
    icon: "◇",
    modules: ["Athlete Houze Command Center"],
  },
  {
    id: "momentum",
    label: "Track Momentum",
    summary: "See consistency and growth trends over time.",
    icon: "↗",
    modules: ["Athlete Houze Command Center"],
  },
  {
    id: "autopilot",
    label: "Follow Autopilot",
    summary: "AI Growth Staff prescribes the next best actions.",
    icon: "⚡",
    modules: ["Athlete Houze Command Center"],
  },
  {
    id: "passport",
    label: "Build Passport",
    summary: "Package proof into a shareable athlete passport.",
    icon: "▣",
    modules: ["Athlete Houze Command Center", "NILRoster"],
  },
  {
    id: "target",
    label: "Target Opportunities",
    summary: "Map fit to programs, sponsors, and outreach targets.",
    icon: "◎",
    modules: ["Recruiting Board", "Recruiting FitMap", "NILRoster"],
  },
  {
    id: "engage",
    label: "Engage Stakeholders",
    summary: "Share context with coaches, parents, and partners.",
    icon: "◉",
    modules: ["Athlete Houze Command Center"],
  },
  {
    id: "unlock",
    label: "Unlock Support",
    summary: "Connect alumni, sponsors, and recovery pathways.",
    icon: "★",
    modules: ["Alumni Impact Network", "Houze Wallet", "NIL Base"],
  },
  {
    id: "grow",
    label: "Grow",
    summary: "Loop back — next cycle, stronger momentum.",
    icon: "↻",
    modules: ["Athlete Houze Command Center"],
  },
];

export const DATA_FLOW_NODES: DataFlowNode[] = [
  {
    id: "training",
    label: "Train & Assess",
    summary: "Sessions, movement capture, and readiness checks.",
    moduleIds: ["monster-mastery", "vanta", "gamespeed"],
  },
  {
    id: "graph",
    label: "Athlete Graph",
    summary: "Unified proof layer across training and content.",
    moduleIds: ["command-center"],
  },
  {
    id: "momentum",
    label: "Momentum Scores",
    summary: "Trend signals — not outcome guarantees.",
    moduleIds: ["command-center"],
  },
  {
    id: "autopilot",
    label: "Autopilot Plan",
    summary: "Prioritized next actions from Growth Staff.",
    moduleIds: ["command-center"],
  },
  {
    id: "passport",
    label: "Athlete Passport",
    summary: "Shareable proof package for stakeholders.",
    moduleIds: ["command-center", "nilroster"],
  },
  {
    id: "visibility",
    label: "Recruit / NIL Visibility",
    summary: "Fit maps, recruiter intel, and profile surfaces.",
    moduleIds: ["recruiter-map", "fitmap", "nilroster"],
  },
  {
    id: "engagement",
    label: "Stakeholder Engagement",
    summary: "Coaches, parents, sponsors see organized context.",
    moduleIds: ["command-center", "nil-base"],
  },
  {
    id: "rewards",
    label: "Support & Rewards",
    summary: "Alumni campaigns, credits, and verified activity.",
    moduleIds: ["alumni-impact", "houze-wallet"],
  },
];

export const DATA_FLOW_EDGES: DataFlowEdge[] = [
  { from: "training", to: "graph" },
  { from: "graph", to: "momentum" },
  { from: "momentum", to: "autopilot" },
  { from: "autopilot", to: "passport" },
  { from: "passport", to: "visibility" },
  { from: "visibility", to: "engagement" },
  { from: "engagement", to: "rewards" },
  { from: "rewards", to: "graph" },
];

export const ROADMAP_ITEMS: RoadmapItem[] = [
  { id: "athlete-graph", label: "Athlete Graph", phase: "now", moduleId: "command-center" },
  { id: "momentum", label: "Momentum Scores", phase: "now", moduleId: "command-center" },
  { id: "autopilot", label: "Autopilot Plan", phase: "now", moduleId: "command-center" },
  { id: "passport", label: "Athlete Passport", phase: "now", moduleId: "command-center" },
  { id: "recruiter-map", label: "Recruiting Board", phase: "now", moduleId: "recruiter-map" },
  { id: "demand-crm", label: "Demand Validation CRM", phase: "future-state", moduleId: "demand-crm" },
  { id: "fitmap", label: "Recruiting FitMap", phase: "now", moduleId: "fitmap" },
  { id: "nilroster", label: "NILRoster", phase: "near-term", moduleId: "nilroster" },
  {
    id: "secrets",
    label: "Secrets to Athleticism AI",
    phase: "near-term",
    moduleId: "secrets-athleticism",
  },
  { id: "rex", label: "Rex Recovery Network", phase: "near-term", moduleId: "rex-recovery" },
  { id: "vanta-gamespeed", label: "Vanta / GameSpeed", phase: "near-term", moduleId: "vanta" },
  { id: "nil-base", label: "NIL Base", phase: "future-state", moduleId: "nil-base" },
  {
    id: "alumni",
    label: "Alumni Impact Network",
    phase: "future-state",
    moduleId: "alumni-impact",
  },
  { id: "wallet", label: "Houze Wallet", phase: "future-state", moduleId: "houze-wallet" },
  { id: "iron-grid", label: "Iron Grid", phase: "future-state", moduleId: "iron-grid" },
  {
    id: "orchestration",
    label: "Ecosystem Orchestration",
    phase: "future-state",
    moduleId: "command-center",
  },
];

export const VISUAL_STAKEHOLDERS: VisualStakeholder[] = [
  {
    id: "athlete",
    role: "Athlete",
    shortLabel: "Athlete",
    entry: "Joins via onboarding or pilot invite.",
    benefit: "Clear next actions, proof, and identity.",
    icon: "A",
    moduleIds: ["command-center", "monster-mastery", "nilroster"],
    angle: 0,
  },
  {
    id: "parent",
    role: "Parent",
    shortLabel: "Parent",
    entry: "Guided onboarding and progress views.",
    benefit: "Visibility without false promises.",
    icon: "P",
    moduleIds: ["command-center", "rex-recovery"],
    angle: 45,
  },
  {
    id: "coach",
    role: "Coach",
    shortLabel: "Coach",
    entry: "Team dashboard and development context.",
    benefit: "Proof signals for better support.",
    icon: "C",
    moduleIds: ["command-center", "monster-mastery", "vanta"],
    angle: 90,
  },
  {
    id: "trainer",
    role: "Trainer / Recovery",
    shortLabel: "Trainer",
    entry: "Recovery logs and readiness notes.",
    benefit: "Organized return-to-training context.",
    icon: "R",
    moduleIds: ["rex-recovery", "vanta"],
    angle: 135,
  },
  {
    id: "school-club",
    role: "School / Club",
    shortLabel: "Facility",
    entry: "Assessment events and pilot programs.",
    benefit: "Development layer and community proof.",
    icon: "S",
    moduleIds: ["recruiter-map", "vanta", "fitmap"],
    angle: 180,
  },
  {
    id: "sponsor",
    role: "Sponsor",
    shortLabel: "Sponsor",
    entry: "Campaign-readiness and fit scoring.",
    benefit: "Safer proof before committing.",
    icon: "$",
    moduleIds: ["nilroster", "nil-base", "houze-wallet"],
    angle: 225,
  },
  {
    id: "alumni",
    role: "Alumni / Donor",
    shortLabel: "Alumni",
    entry: "Community campaigns and giving paths.",
    benefit: "Measurable athlete support.",
    icon: "♦",
    moduleIds: ["alumni-impact", "houze-wallet"],
    angle: 270,
  },
  {
    id: "operator",
    role: "Operator",
    shortLabel: "Operator",
    entry: "Command Center and pilot ops.",
    benefit: "Orchestrates proof into action.",
    icon: "⚙",
    moduleIds: ["command-center", "recruiter-map"],
    angle: 315,
  },
];

export function moduleStatusToPhase(
  status: "mvp" | "mockup" | "near-term" | "future-state",
): PhaseLabel {
  if (status === "mvp" || status === "mockup") return "Now";
  if (status === "near-term") return "Near-Term";
  return "Future";
}

export function polarToPercent(
  angle: number,
  radiusPercent: number,
  cx = 50,
  cy = 50,
): { x: number; y: number } {
  const rad = ((angle - 90) * Math.PI) / 180;
  return {
    x: cx + radiusPercent * Math.cos(rad),
    y: cy + radiusPercent * Math.sin(rad),
  };
}
