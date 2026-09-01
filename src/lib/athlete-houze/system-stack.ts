import type { RouteAvailability } from "./types";

export type SystemLayer = "core" | "surface" | "vision";

export interface SystemModule {
  id: string;
  name: string;
  role: string;
  description: string;
  href?: string;
  layer: SystemLayer;
  availability: RouteAvailability;
}

/** Canonical Athlete Houze system — one spine, not scattered apps. */
export const SYSTEM_NARRATIVE = {
  headline: "One system. One growth engine.",
  mvpLine:
    "The working MVP proves the first workflow. The ecosystem mockup explains the full destination.",
  spineLine: "Athlete Graph is the data spine. Every surface reads from the same athlete context.",
  trustLine: "Momentum, not magic.",
} as const;

export const SYSTEM_MODULES: SystemModule[] = [
  {
    id: "athlete-graph",
    name: "Athlete Graph",
    role: "Data spine",
    description:
      "Connected athlete context — profile, proof, targets, and activity signals in one graph.",
    href: "/dashboard",
    layer: "core",
    availability: "future",
  },
  {
    id: "momentum-scores",
    name: "Momentum Scores",
    role: "Growth measurement",
    description:
      "Documented activity signals across training, proof, visibility, and readiness — not outcome hype.",
    href: "/dashboard/passport",
    layer: "core",
    availability: "mock",
  },
  {
    id: "autopilot-plan",
    name: "Autopilot Plan",
    role: "Next-best actions",
    description:
      "Today's missions and draft-only recommendations — what to train, capture, and document next.",
    href: "/dashboard/passport",
    layer: "core",
    availability: "mock",
  },
  {
    id: "athlete-passport",
    name: "Athlete Passport",
    role: "Proof / profile",
    description:
      "Share-safe readiness documentation — goals, proof cards, and parent-safe summaries.",
    href: "/dashboard/passport",
    layer: "surface",
    availability: "mock",
  },
  {
    id: "recruiter-map",
    name: "Recruiting Board",
    role: "Recruiting pipeline",
    description:
      "Weekly targets, verified contacts, and draft-only outreach for athletes.",
    href: "/recruiting-board",
    layer: "surface",
    availability: "live",
  },
  {
    id: "fitmap",
    name: "Recruiting FitMap",
    role: "School-fit planning",
    description:
      "Private-beta college-fit shortlist and comparison from the current Recruiting Board. Planning aid — not offer predictions. Guided until persistence and ownership checks pass.",
    href: "/dashboard/recruiting-fitmap",
    layer: "surface",
    availability: "mock",
  },
  {
    id: "football-opportunity-graph",
    name: "Football Opportunity Graph",
    role: "Places to keep playing",
    description:
      "Every pathway to keep playing — camps, clubs, JUCO, transfer, and walk-on routes.",
    href: "/demo/contact-tools",
    layer: "surface",
    availability: "mock",
  },
  {
    id: "recruiter-contact-engine",
    name: "Recruiter Contact Engine",
    role: "Public-source contacts and opportunity routing",
    description:
      "Public-source football contacts with fit tiers — verify before use.",
    href: "/demo/contact-tools",
    layer: "surface",
    availability: "mock",
  },
  {
    id: "coach-outreach-drafts",
    name: "Coach Outreach Drafts",
    role: "Draft-only individual outreach",
    description:
      "Human-reviewed outreach drafts — individual outreach only. No email is sent.",
    href: "/dashboard/recruiting-board/drafts",
    layer: "surface",
    availability: "live",
  },
  {
    id: "ecosystem-demo",
    name: "Ecosystem Demo",
    role: "Future-state map",
    description:
      "14-module vision walkthrough — journey loop, athlete types, and stakeholder map.",
    href: "/ecosystem-demo",
    layer: "vision",
    availability: "live",
  },
  {
    id: "investor-package",
    name: "Investor Presentation",
    role: "Evidence-controlled narrative",
    description:
      "Thesis, football wedge, proof labels, and explicit not-yet-proven metrics.",
    href: "/investors",
    layer: "vision",
    availability: "live",
  },
];

export const SYSTEM_LAYER_LABELS: Record<SystemLayer, string> = {
  core: "Core engine",
  surface: "Workflow surfaces",
  vision: "Vision & proof",
};

export function getSystemModuleById(id: string) {
  return SYSTEM_MODULES.find((m) => m.id === id);
}
