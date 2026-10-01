export type ReadinessLabel =
  | "usable-now"
  | "guided-demo"
  | "mock-data"
  | "future-state";

export interface ReadinessLabelConfig {
  id: ReadinessLabel;
  display: string;
  short: string;
  description: string;
}

export const READINESS_LABELS: Record<ReadinessLabel, ReadinessLabelConfig> = {
  "usable-now": {
    id: "usable-now",
    display: "Usable now",
    short: "Usable now",
    description: "You can interact and get a useful output.",
  },
  "guided-demo": {
    id: "guided-demo",
    display: "Guided demo",
    short: "Guided demo",
    description: "Synthetic data teaches the workflow.",
  },
  "mock-data": {
    id: "mock-data",
    display: "Mock data",
    short: "Mock data",
    description: "Visual or sample only — not a live workflow.",
  },
  "future-state": {
    id: "future-state",
    display: "Future-state",
    short: "Future-state",
    description: "Not built yet.",
  },
};

export const FEATURE_READINESS: Record<string, ReadinessLabel> = {
  "passport-builder": "usable-now",
  "recruiting-readiness-check": "usable-now",
  "sponsor-readiness-check": "usable-now",
  "seven-day-autopilot": "usable-now",
  "coach-outreach-draft": "usable-now",
  "proof-checklist": "usable-now",
  "parent-coach-summary": "usable-now",
  "recruiter-map-starter": "guided-demo",
  fitmap: "guided-demo",
  "athlete-graph-snapshot": "guided-demo",
  "momentum-scores": "guided-demo",
  "demand-crm-pipeline": "mock-data",
  "live-coach-contacts": "future-state",
  "auto-email-send": "future-state",
  "live-ai-calls": "future-state",
};

export function getReadinessLabel(id: ReadinessLabel): ReadinessLabelConfig {
  return READINESS_LABELS[id];
}

export function getFeatureReadiness(featureId: string): ReadinessLabel {
  return FEATURE_READINESS[featureId] ?? "mock-data";
}
