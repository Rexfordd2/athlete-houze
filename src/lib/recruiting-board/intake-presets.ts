import { DESIRED_LEVEL_OPTIONS } from "./intake-schema";

export const DESIRED_LEVEL_PRESETS = [
  {
    id: "division_1",
    label: "Division I",
    values: ["college_fbs", "college_fcs"],
  },
  {
    id: "division_2",
    label: "Division II",
    values: ["college_d2"],
  },
  {
    id: "division_3",
    label: "Division III",
    values: ["college_d3"],
  },
  {
    id: "naia",
    label: "NAIA",
    values: ["naia"],
  },
  {
    id: "junior_college",
    label: "Junior College",
    values: ["juco"],
  },
  {
    id: "semi_pro",
    label: "Semi-Pro / Post-grad",
    values: ["semi_pro"],
  },
  {
    id: "open_all",
    label: "Open to all",
    values: DESIRED_LEVEL_OPTIONS.map((option) => option.value),
  },
] as const;

export const SEARCH_RADIUS_PRESETS = [
  { label: "50 miles", value: "50" },
  { label: "100 miles", value: "100" },
  { label: "200 miles", value: "200" },
  { label: "500 miles", value: "500" },
  { label: "National", value: "" },
] as const;

export const URGENCY_PRESETS = [
  { value: "high", label: "High", helper: "I need to act now" },
  { value: "medium", label: "Medium", helper: "I am building my board" },
  { value: "low", label: "Low", helper: "I am exploring options" },
] as const;

export const FOOTBALL_TYPE_PRESETS = [
  { value: "tackle", label: "Tackle" },
  { value: "flag", label: "Flag" },
  { value: "both", label: "Both" },
] as const;

/**
 * Universal note starters for every football position and pathway.
 * These are prompts to complete in the notes box, not prewritten claims.
 */
export const NOTES_HELPER_CHIPS = [
  "My strongest football skills:",
  "My playing style:",
  "Verified stats or measurables:",
  "Leadership, awards, or accomplishments:",
  "What I am working to improve:",
  "Academic priorities:",
  "Travel or location preferences:",
  "What coaches should know about me:",
] as const;

export function isDesiredLevelPresetActive(
  current: string[],
  presetValues: readonly string[],
): boolean {
  return presetValues.length > 0 && presetValues.every((value) => current.includes(value));
}

export function toggleDesiredLevelPreset(
  current: string[],
  presetValues: readonly string[],
): string[] {
  if (isDesiredLevelPresetActive(current, presetValues)) {
    return current.filter((value) => !presetValues.includes(value));
  }
  return [...new Set([...current, ...presetValues])];
}

export function isSearchRadiusPresetActive(
  currentRadius: string,
  presetValue: string,
): boolean {
  return currentRadius.trim() === presetValue.trim();
}

export function appendNotePhrase(notes: string, phrase: string): string {
  const trimmedNotes = notes.trimEnd();
  const trimmedPhrase = phrase.trim();
  const normalizedPhrase = trimmedPhrase.toLowerCase();

  if (!normalizedPhrase) {
    return notes;
  }

  if (notes.toLowerCase().includes(normalizedPhrase)) {
    return notes;
  }

  if (!trimmedNotes) {
    return `${trimmedPhrase} `;
  }

  return `${trimmedNotes}\n${trimmedPhrase} `;
}

export function formatRadiusSummary(radiusMiles: string): string {
  const trimmed = radiusMiles.trim();
  if (!trimmed) {
    return "National (any distance)";
  }
  return `${trimmed} miles`;
}

export function urgencyPresetLabel(value: string): string {
  const preset = URGENCY_PRESETS.find((option) => option.value === value);
  if (!preset) {
    return value;
  }
  return `${preset.label}: ${preset.helper}`;
}
