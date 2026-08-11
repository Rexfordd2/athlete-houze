import { SYSTEM_MODULES } from "@/lib/athlete-houze/system-stack";

export type DemoRole =
  | "athlete"
  | "parent"
  | "coach"
  | "sponsor"
  | "operator";

export interface RoleConfig {
  id: DemoRole;
  label: string;
  shortLabel: string;
  headline: string;
  benefit: string;
  highlightModules: string[];
  accent: string;
}

export const DEMO_ROLES: RoleConfig[] = [
  {
    id: "athlete",
    label: "Athlete",
    shortLabel: "Athlete",
    headline: "Your growth engine",
    benefit: "Train, capture proof, and see what's next.",
    highlightModules: ["momentum-scores", "autopilot-plan", "athlete-passport"],
    accent: "#00b4ff",
  },
  {
    id: "parent",
    label: "Parent / Guardian",
    shortLabel: "Parent",
    headline: "Clear visibility",
    benefit: "Parent-safe summaries without outcome hype.",
    highlightModules: ["athlete-passport", "momentum-scores", "athlete-graph"],
    accent: "#c9a962",
  },
  {
    id: "coach",
    label: "Coach",
    shortLabel: "Coach",
    headline: "Development context",
    benefit: "Proof cards and readiness in one view.",
    highlightModules: ["athlete-graph", "momentum-scores", "autopilot-plan"],
    accent: "#10b981",
  },
  {
    id: "sponsor",
    label: "Sponsor",
    shortLabel: "Sponsor",
    headline: "Campaign-ready proof",
    benefit: "Structured brand-fit signals — not deal promises.",
    highlightModules: ["athlete-passport", "momentum-scores", "coach-outreach-drafts"],
    accent: "#f0d78c",
  },
  {
    id: "operator",
    label: "School / Club / Facility",
    shortLabel: "Operator",
    headline: "Pipeline intelligence",
    benefit: "Recruiting board, opportunity graph, and public-source contacts.",
    highlightModules: ["recruiter-map", "football-opportunity-graph", "recruiter-contact-engine"],
    accent: "#a78bfa",
  },
];

export const LANDING_FLOW = [
  { id: "train", label: "Train", icon: "bolt" as const },
  { id: "prove", label: "Prove", icon: "shield" as const },
  { id: "seen", label: "Get Seen", icon: "eye" as const },
  { id: "unlock", label: "Unlock Opportunity", icon: "star" as const },
];

/** Full system loop for hero animations — Athlete action → Recruiting Board */
export const HERO_SYSTEM_LOOP = [
  {
    id: "action",
    label: "Athlete Action",
    icon: "bolt" as const,
    moduleId: null,
    journeyHint: "Training logged — proof capture queued",
  },
  {
    id: "graph",
    label: "Athlete Graph",
    icon: "graph" as const,
    moduleId: "athlete-graph",
    journeyHint: "Activity linked to athlete profile spine",
  },
  {
    id: "momentum",
    label: "Momentum",
    icon: "gauge" as const,
    moduleId: "momentum-scores",
    journeyHint: "Momentum score updated from activity signals",
  },
  {
    id: "autopilot",
    label: "Autopilot",
    icon: "compass" as const,
    moduleId: "autopilot-plan",
    journeyHint: "Next action unlocked — draft only",
  },
  {
    id: "passport",
    label: "Passport",
    icon: "passport" as const,
    moduleId: "athlete-passport",
    journeyHint: "Passport artifact refreshed with new proof",
  },
  {
    id: "recruiter",
    label: "Recruiting Board",
    icon: "map" as const,
    moduleId: "recruiter-map",
    journeyHint: "Target school fit recalculated — outreach draft ready",
  },
];

/** Demo page journey loop — 10–15s cycle at ~2.5s per step */
export const DEMO_JOURNEY_LOOP = [
  { id: "train", label: "Train", journeyHint: "Session logged in Athlete Graph" },
  { id: "capture", label: "Capture Proof", journeyHint: "Film + assessment snapshot saved" },
  { id: "score", label: "Score Momentum", journeyHint: "Momentum ring updated — not outcome guarantees" },
  { id: "autopilot", label: "Autopilot Next Step", journeyHint: "Draft action surfaced for human review" },
  { id: "passport", label: "Passport Updated", journeyHint: "Proof tile added to Athlete Passport" },
  { id: "recruiter", label: "Recruiting Board Action", journeyHint: "Target school follow-up queued — draft only" },
];

export const SYSTEM_FLOW = [
  { id: "activity", label: "Activity", moduleId: null },
  { id: "graph", label: "Athlete Graph", moduleId: "athlete-graph" },
  { id: "momentum", label: "Momentum", moduleId: "momentum-scores" },
  { id: "autopilot", label: "Autopilot", moduleId: "autopilot-plan" },
  { id: "passport", label: "Passport", moduleId: "athlete-passport" },
  { id: "recruiter", label: "Recruiting Board", moduleId: "recruiter-map" },
  { id: "outreach", label: "Coach Outreach", moduleId: "coach-outreach-drafts" },
];

export const JOURNEY_MVP = [
  { id: "train", label: "Train", short: "Monster Mastery session logged" },
  { id: "capture", label: "Capture proof", short: "Film + assessment snapshot" },
  { id: "profile", label: "Build profile", short: "Passport + momentum ring" },
  { id: "target", label: "Target schools", short: "Fit tiers on recruiter board" },
  { id: "visibility", label: "Improve visibility", short: "Outreach drafts + contact routing" },
];

export const MVP_STACK_NODES = SYSTEM_MODULES.filter(
  (m) =>
    m.id !== "ecosystem-demo" && m.id !== "investor-package",
).map((m) => ({
  id: m.id,
  name: m.name,
  role: m.role,
  href: m.href,
  layer: m.layer,
}));

export const STAKEHOLDER_ORBIT = [
  { id: "athletes", label: "Athletes", angle: 0, size: "lg" as const },
  { id: "parents", label: "Parents", angle: 51, size: "md" as const },
  { id: "coaches", label: "Coaches", angle: 103, size: "md" as const },
  { id: "sponsors", label: "Sponsors", angle: 154, size: "md" as const },
  { id: "schools", label: "Schools", angle: 206, size: "md" as const },
  { id: "operators", label: "Operators", angle: 257, size: "sm" as const },
  { id: "partners", label: "Partners", angle: 309, size: "sm" as const },
];

export const CRM_PIPELINE_STAGES = [
  { id: "intake", label: "Event / QR intake", count: "—" },
  { id: "opt-in", label: "Opt-in captured", count: "—" },
  { id: "interview", label: "Discovery", count: "—" },
  { id: "pilot", label: "Pilot interest", count: "—" },
  { id: "partner", label: "Partner signal", count: "—" },
];
