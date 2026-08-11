import type { DemoAthletePassport } from "./types";

export const DEMO_ATHLETE_PASSPORT: DemoAthletePassport = {
  id: "00000000-0000-4000-8000-000000000001",
  displayName: "Jaylen Carter",
  slug: "jaylen-carter-wr27",
  sport: "Football",
  position: "Wide Receiver (Slot / YAC)",
  gradYear: 2027,
  school: "Westlake High School",
  location: "Austin, TX area",
  archetype: "Slot Receiver / YAC Weapon",
  goals: [
    "Organize proof of route-running and yards-after-catch development",
    "Build a recruiting-ready documentation packet for fit-focused outreach",
    "Improve sponsor-readiness story without outcome guarantees",
  ],
  parentSafeSummary:
    "Jaylen is building organized proof of training consistency, assessment snapshots, and next-step clarity. This mock passport shows readiness documentation — not recruiting or NIL outcome promises.",
  recruitingReadiness:
    "Recruiting-ready documentation in progress: proof cards, school-fit tiers, and public institutional contact references. Fit-focused — not offer guarantees.",
  sponsorReadiness:
    "Sponsor-ready structure forming: brand fit notes, proof assets, and campaign-readiness checklist. Documentation only — not deal guarantees.",
  proofAssets: [
    {
      id: "proof-1",
      title: "Route tree session highlights",
      type: "Training proof",
      summary: "Slot releases, stem discipline, and YAC finish clips from Monster Mastery block.",
      capturedAt: "2026-06-12",
    },
    {
      id: "proof-2",
      title: "Assessment movement snapshot",
      type: "Assessment",
      summary: "Change-of-direction and acceleration markers from demo assessment event.",
      capturedAt: "2026-06-08",
    },
    {
      id: "proof-3",
      title: "Coach-ready development summary",
      type: "Documentation",
      summary: "One-page development focus for support conversations with high school staff.",
      capturedAt: "2026-06-15",
    },
  ],
  trainingSnapshot: {
    focus: "Release consistency, stem leverage, and contested-catch finish",
    sessionsThisMonth: 12,
    lastSessionSummary:
      "Monster Mastery slot package — 18 routes, video proof captured, momentum logged to Athlete Graph (mock).",
  },
};
