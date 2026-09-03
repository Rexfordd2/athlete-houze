import type { FilmStatus, ProgressiveIntakeSnapshot } from "@/lib/progressive-profile/types";
import { mergeMissingPublicLinkProof } from "@/lib/recruiting-board/proof-readiness";
import type { MissingProofItem } from "@/lib/recruiting-board/types";

/**
 * Reconciles durable proof rows with the intake snapshot saved at board build.
 * The server performs the same merge from its durable intake; this client path
 * keeps the first render accurate while that owned-board response is loading.
 */
export function mergeFitMapMissingProof(input: {
  stored?: MissingProofItem[] | null;
  intake?: ProgressiveIntakeSnapshot | null;
  filmStatus?: FilmStatus | null;
  athleteId?: string | null;
}): MissingProofItem[] {
  return mergeMissingPublicLinkProof({
    stored: input.stored,
    intake: input.intake
      ? {
          filmLinkOptional: input.intake.filmLinkOptional,
          profileLinkOptional: input.intake.profileLinkOptional,
        }
      : null,
    athleteId: input.athleteId,
  });
}
