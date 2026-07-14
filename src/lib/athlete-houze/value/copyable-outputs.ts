import type { ProofAssetGap, RecruiterBoardTier } from "./compute-athlete-readiness";
import type { DemoAthleteInput } from "./demo-athlete-input";
import { getAthleteDisplayName } from "./demo-athlete-input";
import {
  createCoachOutreachDraft,
  createParentCoachSummary,
  createRecruiterTargetBoard,
  createSevenDayAutopilotPlan,
  computeProofAssetGaps,
} from "./compute-athlete-readiness";

export function parentCoachSummaryText(input: DemoAthleteInput): string {
  const summary = createParentCoachSummary(input);
  const lines = [
    summary.headline,
    "",
    ...summary.paragraphs,
    "",
    "Proof highlights:",
    ...summary.proofHighlights.map((h) => `• ${h}`),
    "",
    summary.gaps.length > 0 ? "Gaps to close:" : "Gaps to close: (none flagged)",
    ...summary.gaps.map((g) => `• ${g}`),
    "",
    summary.disclaimer,
  ];
  return lines.join("\n");
}

export function sevenDayPlanText(input: DemoAthleteInput): string {
  const plan = createSevenDayAutopilotPlan(input);
  const name = getAthleteDisplayName(input);
  const lines = [
    `7-Day Autopilot Plan — ${name}`,
    "Draft-only actions. Human review required. No guarantees.",
    "",
    ...plan.map(
      (day) => `Day ${day.day}: ${day.title}\n  Action: ${day.action}\n  Time: ${day.duration}`,
    ),
    "",
    "Momentum, not magic.",
  ];
  return lines.join("\n");
}

export function proofChecklistText(input: DemoAthleteInput): string {
  const gaps = computeProofAssetGaps(input);
  const missing = gaps.filter((g) => !g.present);
  const present = gaps.filter((g) => g.present);

  const lines = [
    "Proof Asset Checklist",
    "Check off items as you capture them — demo-generated from your inputs.",
    "",
    "Still needed:",
    ...(missing.length > 0
      ? missing.map((g) => formatGapLine(g))
      : ["• (none flagged — keep maintaining proof)"]),
    "",
    "Already captured:",
    ...(present.length > 0
      ? present.map((g) => `✓ ${g.label}`)
      : ["• (none yet — add details above)"]),
    "",
    "No outcome guarantees. Documentation only.",
  ];
  return lines.join("\n");
}

export function coachOutreachDraftText(input: DemoAthleteInput): string {
  const draft = createCoachOutreachDraft(input);
  return [
    "DRAFT-ONLY OUTREACH — NOT SENT",
    draft.disclaimer,
    "",
    `Subject: ${draft.subject}`,
    "",
    draft.body,
    "",
    `Suggested follow-up days: ${draft.followUpDays.join(", ")}`,
    "",
    "Human-reviewed outreach only.",
  ].join("\n");
}

export function targetBoardStarterText(input: DemoAthleteInput): string {
  const board = createRecruiterTargetBoard(input);
  const lines = [
    "Football Recruiting Target Board Starter",
    "Fictional sample schools — replace with your real research.",
    `Suggested target level: ${board.suggestedLevel}`,
    "",
    ...board.tiers.flatMap((tier) => formatTier(tier)),
    "",
    "Recruiting stages:",
    ...board.stages.map(
      (s) => `• ${s.label} — ${s.status === "done" ? "in progress/done" : s.status}`,
    ),
    "",
    board.missingProof.length > 0
      ? `Missing proof before outreach:\n${board.missingProof.map((p) => `• ${p}`).join("\n")}`
      : "Proof checklist looks starter-ready — still human-review all outreach.",
    "",
    "Draft-only. No email sent. No recruiting or offer promises.",
  ];
  return lines.join("\n");
}

export function followUpChecklistText(input: DemoAthleteInput): string {
  const draft = createCoachOutreachDraft(input);
  const name = getAthleteDisplayName(input);
  return [
    `Follow-Up Checklist — ${name}`,
    "Draft-only reminders. No automatic sending.",
    "",
    `Day ${draft.followUpDays[0]}: Check if coach opened / replied. If no reply, prepare polite follow-up draft.`,
    `Day ${draft.followUpDays[1]}: Send human-reviewed follow-up or add new proof link.`,
    `Day ${draft.followUpDays[2]}: Reassess fit tier. Add or remove schools from target board.`,
    "",
    "Always cc parent/guardian for minors.",
    "No recruiting or offer promises.",
  ].join("\n");
}

export function focusGroupTemplateText(): string {
  return [
    "Athlete Houze Focus Group — Feedback Capture Template",
    "Not yet proven — for manual discovery only.",
    "",
    "Session goal: Learn if athletes/parents want organized proof + next-step clarity.",
    "",
    "Questions:",
    "1. What proof do you wish you had organized today?",
    "2. Where does recruiting outreach feel confusing or risky?",
    "3. Would a 7-day action plan help your family stay aligned?",
    "4. What would make a passport-style summary trustworthy?",
    "5. What would you NOT want an app to promise?",
    "",
    "Capture: role (athlete/parent/coach), sport, grad year range, top pain, interest level.",
    "Do NOT collect private contact info in this demo template. No PII.",
    "",
    "Label all signals: not yet proven until manually documented.",
  ].join("\n");
}

export function focusGroupQuestionsText(): string {
  return [
    "Focus Group Questions (copy-ready)",
    "",
    "• What proof assets are hardest to organize right now?",
    "• How do you decide which schools to contact first?",
    "• What makes coach outreach feel safe for your family?",
    "• Would a parent/coach summary help before sending messages?",
    "• What outcomes should we never promise?",
    "",
    "Use with opt-in participants only. No PII in demo notes.",
  ].join("\n");
}

function formatGapLine(gap: ProofAssetGap): string {
  return `• [${gap.priority.toUpperCase()}] ${gap.label} — ${gap.reason}`;
}

function formatTier(tier: { tier: RecruiterBoardTier["tier"]; schools: RecruiterBoardTier["schools"] }): string[] {
  return [
    `${tier.tier}:`,
    ...tier.schools.map((s) => `  • ${s.name} (${s.division}) — ${s.note}`),
    "",
  ];
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
