import type { AthleteFacingWeeklyPackage } from "@/lib/recruiting-board/types";

export function buildPlainEnglishWeeklyPlan(pkg: AthleteFacingWeeklyPackage): string[] {
  const summary = pkg.pathwaySummary;
  const lines: string[] = [];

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
      lines.push(`Before you message coaches, add: ${summary.proofGaps}.`);
    } else {
      lines.push("Your film and profile links look good. Double-check them before you reach out.");
    }
  } else {
    lines.push("Your plan is ready. Start with your top schools on the recruiting board.");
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
  lines.push(
    "Step 2: Copy a message draft from Draft Center. Rewrite it in your own words.",
  );
  lines.push(
    "Step 3: Send the message yourself through the way to reach the program you checked.",
  );

  return lines;
}
