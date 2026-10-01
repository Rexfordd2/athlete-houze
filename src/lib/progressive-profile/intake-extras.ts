import type {
  ActorRole,
  FilmStatus,
  ProgressiveIntakeSnapshot,
  ProgressiveProfileExtras,
} from "./types";
import type { RecruitingIntakeWizardState } from "@/lib/recruiting-board/intake-wizard";

export interface ProgressiveIntakeExtrasForm {
  actorRole: ActorRole;
  filmStatus: FilmStatus;
  gpaBand: string | null;
  gpaSeasonSkipped: boolean;
  primaryGoal: string;
  exploringUnsure: boolean;
}

export const DEFAULT_PROGRESSIVE_INTAKE_EXTRAS: ProgressiveIntakeExtrasForm = {
  actorRole: "athlete",
  filmStatus: "no-film",
  gpaBand: null,
  gpaSeasonSkipped: false,
  primaryGoal: "",
  exploringUnsure: false,
};

export const FILM_STATUS_OPTIONS: { value: FilmStatus; label: string }[] = [
  { value: "no-film", label: "No film yet" },
  { value: "raw-clips", label: "Raw clips only" },
  { value: "highlight-ready", label: "Highlight-ready" },
  { value: "full-game-ready", label: "Full-game ready" },
];

export const GPA_BAND_OPTIONS: { value: string; label: string }[] = [
  { value: "below_2.5", label: "Below 2.5" },
  { value: "2.5_2.9", label: "2.5–2.9" },
  { value: "3.0_3.4", label: "3.0–3.4" },
  { value: "3.5_plus", label: "3.5+" },
];

export function gpaBandLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  return GPA_BAND_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

export function resolveGpaReviewDisplay(input: {
  academicGpaOptional?: string | null;
  gpaBand?: string | null;
  gpaSeasonSkipped?: boolean;
}): string {
  if (input.gpaSeasonSkipped) return "Skipped";
  const typed = input.academicGpaOptional?.trim();
  if (typed) return typed;
  const band = gpaBandLabel(input.gpaBand ?? null);
  if (band) return band;
  return "Not added";
}

export function persistGpaBandValue(bandValue: string): string {
  return gpaBandLabel(bandValue) ?? bandValue;
}

export const PRIMARY_GOAL_OPTIONS = [
  "Build a clear school shortlist",
  "Get film ready for coaches",
  "Explore realistic fit levels",
  "Involve my parent/guardian",
  "Prepare for outreach drafts this month",
  "Understand academics + eligibility basics",
] as const;

export function toProgressiveExtrasPayload(
  form: ProgressiveIntakeExtrasForm,
  wizard: RecruitingIntakeWizardState,
  boardBuiltAt?: string,
): ProgressiveProfileExtras {
  const radius =
    wizard.radiusMiles.trim() === ""
      ? null
      : Number.parseInt(wizard.radiusMiles, 10);

  const intakeSnapshot: ProgressiveIntakeSnapshot = {
    position: wizard.position,
    gradYear: wizard.gradYear,
    currentLevel: wizard.currentLevel,
    desiredLevels: wizard.desiredLevels,
    statesRegions: wizard.statesRegions,
    footballType: wizard.footballType,
    radiusMiles: Number.isFinite(radius) ? radius : null,
    academicGpaOptional:
      wizard.academicGpaOptional ||
      persistGpaBandValue(form.gpaSeasonSkipped ? "" : form.gpaBand ?? "") ||
      "",
    filmLinkOptional: wizard.filmLinkOptional || "",
    profileLinkOptional: wizard.profileLinkOptional || "",
    urgency: wizard.urgency,
    notes: wizard.notes || "",
    boardBuiltAt: boardBuiltAt ?? new Date().toISOString(),
  };

  return {
    actorRole: form.actorRole,
    filmStatus: form.filmStatus,
    gpaBand: form.gpaSeasonSkipped ? null : form.gpaBand,
    gpaSeasonSkipped: form.gpaSeasonSkipped,
    primaryGoal: form.primaryGoal.trim() || undefined,
    exploringUnsure: form.exploringUnsure,
    stayNearHome: (wizard.notes || "").toLowerCase().includes("close to home"),
    travelRadiusNoted: Boolean(wizard.radiusMiles.trim()),
    previousPosition: wizard.position.toUpperCase(),
    intakeSnapshot,
  };
}
