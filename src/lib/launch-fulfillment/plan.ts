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
