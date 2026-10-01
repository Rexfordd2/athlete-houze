import type { AthleteFacingWeeklyPackage } from "@/lib/recruiting-board/types";
import { deriveAthleteRecruitingActionState } from "@/lib/recruiting-board/athlete-action-state";

export function buildPlainEnglishWeeklyPlan(
  pkg: AthleteFacingWeeklyPackage,
  draftCount?: number | null,
): string[] {
  const summary = pkg.pathwaySummary;
  const lines: string[] = [];
  const action = deriveAthleteRecruitingActionState({
    package: pkg,
    draftCount: draftCount ?? pkg.outreachDrafts.length,
  });

  if (summary) {
    lines.push(
      `This week you have ${summary.best25Count} top schools and ${summary.additional75Count} more schools to look at.`,
    );
    if (summary.fallbackCount > 0) {
      lines.push(
        `${summary.fallbackCount} ways to reach programs need extra checking. Go through each one carefully.`,
      );
    }
    if (summary.proofGaps && summary.proofGaps !== "None flagged") {
      lines.push(`Before you reach out, add: ${summary.proofGaps}.`);
    } else {
      lines.push("Your film and profile links look good. Double-check them before you reach out.");
    }
  } else {
    lines.push(
      `Your plan is ready. You have ${action.counts.bestTargetCount} Best targets and ${action.counts.draftCount} outreach drafts.`,
    );
  }

  if (pkg.missingProof.length > 0) {
    const high = pkg.missingProof.filter((p) => p.priority === "high");
    if (high.length > 0) {
      lines.push(
        `Add these first: ${high.map((p) => p.proofItem).join(", ")}.`,
      );
    }
  }

  lines.push(
    "Step 1: Open each link on your recruiting board. Make sure it goes to the right school page.",
  );

  switch (action.state) {
    case "drafts_available":
      lines.push(
        "Step 2: Open Message Studio. Write or rewrite one school message in your own words, then copy it.",
      );
      lines.push(
        "Step 3: Send the message yourself through the way to reach the program you checked.",
      );
      break;
    case "questionnaire_available":
      lines.push(
        "Step 2: Complete official football questionnaires from your board — one school at a time.",
      );
      lines.push(
        "Step 3: Record each submission. Do not invent a coach email or send bulk messages.",
      );
      break;
    case "staff_directory_available":
      lines.push(
        "Step 2: Review official football staff directories and verify the school page first.",
      );
      lines.push(
        "Step 3: Prepare film and profile links. Do not guess a coach name or contact.",
      );
      break;
    case "official_program_paths_only":
      lines.push(
        "Step 2: Review official football program pages while recruiting paths are verified.",
      );
      lines.push(
        "Step 3: Look for an official questionnaire or staff directory — never invent contacts.",
      );
      break;
    case "contact_enrichment_pending":
      lines.push(
        "Step 2: Strengthen film and profile materials while contacts are verified.",
      );
      lines.push(
        "Step 3: Return to Message Studio later — no messages were created yet for safety.",
      );
      break;
    case "completed_empty":
      lines.push(
        "Step 2: Review your intake selections before starting another search.",
      );
      lines.push(
        "Step 3: Confirm level, geography, and materials, then build again carefully.",
      );
      break;
  }

  return lines;
}
