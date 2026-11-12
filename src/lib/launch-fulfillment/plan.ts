import type { ProofChecklistItem } from "@/lib/recruiting-board/proof-checklist";

export interface FourteenDayTask {
  id: string;
  day: number;
  title: string;
  why: string;
  how: string;
  priority: "High" | "Medium" | "Low";
  sourceProofItem: string | null;
}

const BASELINE: FourteenDayTask[] = [
  {
    id: "day-1-confirm-profile",
    day: 1,
    title: "Confirm saved football profile details",
    why: "The guided review uses the athlete record, not the anonymous scan session.",
    how: "Open Profile and confirm position, graduation year, and geography.",
    priority: "High",
    sourceProofItem: null,
  },
  {
    id: "day-2-parent-read",
    day: 2,
    title: "Read the parent summary with a guardian",
    why: "Families should see the same gaps and next steps the operator is checking.",
    how: "Open the authorized parent summary. Do not share it with a public link.",
    priority: "Medium",
    sourceProofItem: null,
  },
  {
    id: "day-14-review",
    day: 14,
    title: "Complete the 20-minute review request",
    why: "The sprint includes a human review, not an automated booking confirmation.",
    how: "Request a review time from the Proof Sprint page. Wait for operator status — there is no fake calendar confirmation.",
    priority: "Medium",
    sourceProofItem: null,
  },
];

function dayForPriority(priority: ProofChecklistItem["priority"], index: number): number {
  if (priority === "High") return Math.min(3 + index, 7);
  if (priority === "Medium") return Math.min(8 + index, 11);
  return Math.min(12 + index, 13);
}

export function buildFourteenDayPlan(gaps: readonly ProofChecklistItem[]): FourteenDayTask[] {
  const fromGaps: FourteenDayTask[] = gaps.slice(0, 10).map((gap, index) => ({
    id: `proof-${gap.id}`,
    day: dayForPriority(gap.priority, index),
    title: gap.whatIsMissing,
    why: gap.whyItMatters,
    how: gap.howToFix,
    priority: gap.priority,
    sourceProofItem: gap.sourceProofItem,
  }));

  return [...BASELINE.filter((task) => task.day === 1), ...fromGaps, ...BASELINE.filter((task) => task.day !== 1)]
    .sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
}

export interface CasePlanFacts {
  sessionId: string | null;
  proofGaps: readonly ProofChecklistItem[];
  targetCount: number;
  verifiedTargetCount: number;
  graphObservationCount: number;
  unavailable: boolean;
}

export interface CasePlan {
  tasks: FourteenDayTask[];
  /** Why these tasks, in the athlete's own terms. Shown with the plan. */
  basis: string;
  gapDriven: boolean;
}

/**
 * The 14-day plan for one case. Gap tasks come from the athlete's saved
 * board, plus FitMap verification and Athlete Graph gaps the records show.
 */
export function buildCasePlan(facts: CasePlanFacts): CasePlan {
  const extra: ProofChecklistItem[] = [];
  const unverified = Math.max(0, facts.targetCount - facts.verifiedTargetCount);
  if (unverified > 0) {
    extra.push({
      id: "fitmap-unverified",
      whatIsMissing: `Check ${unverified} FitMap program${unverified === 1 ? "" : "s"} still unverified`,
      whyItMatters: "Unverified programs stay labeled uncertain until a source is checked.",
      howToFix: "Open Recruiting FitMap and record the official program page you checked for each one.",
      priority: "High",
      sourceProofItem: "FitMap verification",
    });
  }
  if (facts.sessionId && facts.graphObservationCount === 0) {
    extra.push({
      id: "graph-first-measurement",
      whatIsMissing: "Record one measured result in Athlete Graph",
      whyItMatters: "The Athlete Graph has no saved measurement, so it cannot show measured proof yet.",
      howToFix: "Add a measurement you can source, such as a timed 40 or a verified height, with the date it was taken.",
      priority: "Medium",
      sourceProofItem: "Athlete Graph measurement",
    });
  }
  const gaps = [...facts.proofGaps, ...extra];
  const tasks = buildFourteenDayPlan(gaps);

  let basis: string;
  if (facts.unavailable) {
    basis = "Saved records could not be read just now, so this plan shows only the standard steps. Reload to see gap tasks.";
  } else if (!facts.sessionId) {
    basis = "No Recruiting Board is saved for this athlete yet. Save the Opportunity Scan so the plan can come from real proof gaps.";
  } else if (gaps.length === 0) {
    basis = "The saved board lists no missing proof, FitMap programs are verified, and the Athlete Graph has measurements. Only the standard profile, parent, and review steps remain.";
  } else {
    const parts = [
      facts.proofGaps.length ? `${facts.proofGaps.length} missing-proof item${facts.proofGaps.length === 1 ? "" : "s"} from the saved board` : null,
      unverified ? `${unverified} unverified FitMap program${unverified === 1 ? "" : "s"}` : null,
      facts.sessionId && facts.graphObservationCount === 0 ? "no Athlete Graph measurement" : null,
    ].filter(Boolean);
    basis = `Built from this athlete's records: ${parts.join(", ")}.`;
  }
  return { tasks, basis, gapDriven: gaps.length > 0 };
}
