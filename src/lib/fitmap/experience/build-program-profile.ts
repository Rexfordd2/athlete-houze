import type { CollegeFitShortlistItem } from "@/lib/recruiting-board/college-fit-shortlist";
import type { RecruitingTarget } from "@/lib/recruiting-board/types";
import { hasUsableSourceUrl } from "@/lib/recruiting-board/target-board";
import type { FitMapDecisionRecord } from "../decisions";
import type { FitMapEvaluationSnapshot, FitMapPreferenceInput } from "../engine/types";
import { summarizeStyleTags } from "../research/style-taxonomy";
import {
  buildCampusLifestyleRows,
  type CampusLifestyleRow,
  VISIT_VERIFY_QUESTIONS,
} from "./campus-lifestyle";
import type { FitMapProgramSection } from "./paths";
import { FITMAP_PROGRAM_SECTION_LABELS } from "./paths";
import type { PublicProgramFootballObservation } from "@/lib/football/observations";

export interface ProgramProfileView {
  targetId: string;
  organizationId: string;
  organizationName: string;
  level: string;
  location: string;
  sourceUrl: string | null;
  sourceVerification: string;
  lastVerifiedDate: string;
  decision: FitMapDecisionRecord | null;
  snapshot: FitMapEvaluationSnapshot | null;
  stale: boolean;
  sections: Array<{
    id: FitMapProgramSection;
    label: string;
    summary: string;
  }>;
  campus: CampusLifestyleRow[];
  visitQuestions: readonly string[];
  styleSummary: {
    evidenceKind: "declared" | "observed" | "inferred";
    tags: string[];
    usableForAlignment: boolean;
  };
  footballObservations: PublicProgramFootballObservation[];
}

const UNKNOWN_SECTION = "Not stored from an official source. Unknown until verified.";

export function buildProgramProfileView(input: {
  target: RecruitingTarget;
  shortlistItem?: CollegeFitShortlistItem | null;
  snapshot?: FitMapEvaluationSnapshot | null;
  decision?: FitMapDecisionRecord | null;
  preferences?: FitMapPreferenceInput | null;
  schemeTags?: string[];
  evidenceClass?: "declared" | "observed" | "inferred" | "verified_feedback" | "unverified";
  footballObservations?: PublicProgramFootballObservation[];
  now?: Date;
}): ProgramProfileView {
  const sourceUrl = hasUsableSourceUrl(input.target) ? input.target.bestContactUrl.trim() : null;
  const style = summarizeStyleTags({
    tags: input.schemeTags ?? [],
    evidenceClass: input.evidenceClass ?? "unverified",
  });
  const snapshot = input.snapshot ?? null;
  const stale = snapshot
    ? new Date(snapshot.staleAt).getTime() <= (input.now ?? new Date()).getTime()
    : false;

  const factor = (dimension: string) =>
    snapshot?.factors.find((row) => row.dimension === dimension);

  const sections: ProgramProfileView["sections"] = [
    {
      id: "overview",
      label: FITMAP_PROGRAM_SECTION_LABELS.overview,
      summary: input.shortlistItem
        ? `${input.shortlistItem.fitConfidence}. ${input.shortlistItem.recommendedNextAction}`
        : "This program is on your Recruiting Board. Recruiting FitMap does not invent a score.",
    },
    {
      id: "history",
      label: FITMAP_PROGRAM_SECTION_LABELS.history,
      summary: UNKNOWN_SECTION,
    },
    {
      id: "coaches",
      label: FITMAP_PROGRAM_SECTION_LABELS.coaches,
      summary: factor("coaching_staff_stability")?.explanation ?? UNKNOWN_SECTION,
    },
    {
      id: "system",
      label: FITMAP_PROGRAM_SECTION_LABELS.system,
      summary: style.knownTags.length
        ? `${style.evidenceKind} tags: ${style.knownTags.join(", ")}. ${
            style.usableForAlignment ? "" : "Inferred or unverified tags stay unknown."
          }`
        : UNKNOWN_SECTION,
    },
    {
      id: "roster",
      label: FITMAP_PROGRAM_SECTION_LABELS.roster,
      summary: factor("roster_position_opportunity")?.explanation ?? UNKNOWN_SECTION,
    },
    {
      id: "academics",
      label: FITMAP_PROGRAM_SECTION_LABELS.academics,
      summary:
        factor("academic_alignment")?.explanation ??
        factor("affordability")?.explanation ??
        UNKNOWN_SECTION,
    },
    {
      id: "campus",
      label: FITMAP_PROGRAM_SECTION_LABELS.campus,
      summary: factor("campus_lifestyle")?.explanation ?? UNKNOWN_SECTION,
    },
    {
      id: "family",
      label: FITMAP_PROGRAM_SECTION_LABELS.family,
      summary: "Record family priorities, visit questions, and a parent/coach-safe summary.",
    },
  ];

  return {
    targetId: input.target.id,
    organizationId: input.target.organizationId,
    organizationName: input.target.organizationName,
    level: input.shortlistItem?.level ?? input.target.opportunityLevel ?? "Not listed",
    location: input.shortlistItem?.location ?? "",
    sourceUrl,
    sourceVerification: input.shortlistItem?.sourceVerification ?? "Not verified",
    lastVerifiedDate: input.shortlistItem?.lastVerifiedDate ?? "Unknown",
    decision: input.decision ?? null,
    snapshot,
    stale,
    sections,
    campus: buildCampusLifestyleRows({
      snapshot,
      preferences: input.preferences,
      schoolState: null,
      locationLabel: input.shortlistItem?.location,
    }),
    visitQuestions: VISIT_VERIFY_QUESTIONS,
    styleSummary: {
      evidenceKind: style.evidenceKind,
      tags: style.knownTags,
      usableForAlignment: style.usableForAlignment,
    },
    footballObservations: input.footballObservations ?? [],
  };
}
