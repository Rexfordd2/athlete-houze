import type { FilmStatus, ProgressiveIntakeSnapshot } from "@/lib/progressive-profile/types";
import { assessProofLinkReadiness } from "@/lib/recruiting-board/proof-readiness";
import type { MissingProofItem } from "@/lib/recruiting-board/types";

function includesProofKind(items: MissingProofItem[], kind: "film" | "profile"): boolean {
  return items.some((item) => item.proofItem.toLowerCase().includes(kind));
}

/**
 * Reconciles durable proof rows with the intake snapshot saved at board build.
 * This prevents "No film yet" or an empty athlete profile from rendering as
 * zero proof gaps when the optional proof-row read is absent or degraded.
 */
export function mergeFitMapMissingProof(input: {
  stored?: MissingProofItem[] | null;
  intake?: ProgressiveIntakeSnapshot | null;
  filmStatus?: FilmStatus | null;
  athleteId?: string | null;
}): MissingProofItem[] {
  const merged = [...(input.stored ?? [])];
  if (!input.intake) return merged;

  const readiness = assessProofLinkReadiness({
    intake: {
      filmLinkOptional: input.intake.filmLinkOptional ?? "",
      profileLinkOptional: input.intake.profileLinkOptional ?? "",
    },
    filmStatus: input.filmStatus ?? null,
  });
  const athleteId = input.athleteId ?? "";

  if (!readiness.filmLinkWorks && !includesProofKind(merged, "film")) {
    merged.push({
      athleteId,
      proofItem: "Public film link",
      priority: "High",
      notes: "A usable public film URL is not stored.",
    });
  }
  if (!readiness.profileLinkWorks && !includesProofKind(merged, "profile")) {
    merged.push({
      athleteId,
      proofItem: "Public athlete profile",
      priority: "Medium",
      notes: "A usable public profile URL is not stored.",
    });
  }
  return merged;
}
