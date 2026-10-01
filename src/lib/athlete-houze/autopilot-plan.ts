import type { AutopilotMission } from "./types";

export const DEMO_AUTOPILOT_MISSIONS: AutopilotMission[] = [
  {
    id: "m1",
    title: "Capture YAC proof clip",
    description: "Record one clean slot release rep for passport proof card (draft).",
    status: "ready",
    draftOnly: true,
  },
  {
    id: "m2",
    title: "Review school-fit tier list",
    description: "Confirm fit tiers on the recruiting board mock — human review required.",
    status: "draft",
    draftOnly: true,
  },
  {
    id: "m3",
    title: "Parent-safe summary check",
    description: "Ensure share view language stays recruiting-ready, not outcome promises.",
    status: "ready",
    draftOnly: true,
  },
];
