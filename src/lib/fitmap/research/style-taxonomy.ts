import { normalizeToken } from "../engine/factor";
import type { FitMapResearchEvidenceClass } from "./types";

export const FOOTBALL_STYLE_TAGS = {
  offense: [
    "spread",
    "pro_style",
    "air_raid",
    "west_coast",
    "option",
    "rpo",
    "power_gap",
    "zone",
    "multiple",
  ],
  defense: ["4-3", "3-4", "4-2-5", "3-3-5", "press_man", "zone_heavy"],
  tempo: ["tempo_no_huddle", "ball_control"],
} as const;

const KNOWN_FOOTBALL_TAGS = new Set<string>([
  ...FOOTBALL_STYLE_TAGS.offense,
  ...FOOTBALL_STYLE_TAGS.defense,
  ...FOOTBALL_STYLE_TAGS.tempo,
]);

export const STYLE_SPORT_TAXONOMIES: Record<string, typeof FOOTBALL_STYLE_TAGS | { custom: string[] }> =
  {
    football: FOOTBALL_STYLE_TAGS,
  };

export function normalizeStyleTag(tag: string): string {
  const raw = normalizeToken(tag);
  if (raw === "prostyle" || raw === "pro-style") return "pro_style";
  if (raw === "airraid") return "air_raid";
  if (raw === "westcoast") return "west_coast";
  if (raw === "power" || raw === "gap" || raw === "power/gap") return "power_gap";
  if (raw === "4_3" || raw === "43") return "4-3";
  if (raw === "3_4" || raw === "34") return "3-4";
  if (raw === "4_2_5" || raw === "425") return "4-2-5";
  if (raw === "3_3_5" || raw === "335") return "3-3-5";
  if (raw === "press" || raw === "man" || raw === "press/man") return "press_man";
  if (raw === "zoneheavy") return "zone_heavy";
  if (
    raw === "no_huddle" ||
    raw === "tempo" ||
    raw === "tempo/no-huddle" ||
    raw === "tempo/no_huddle"
  ) {
    return "tempo_no_huddle";
  }
  if (raw === "ballcontrol") return "ball_control";
  return raw;
}

export function isKnownFootballStyleTag(tag: string): boolean {
  return KNOWN_FOOTBALL_TAGS.has(normalizeStyleTag(tag));
}

export function classifyStyleEvidence(
  evidenceClass: FitMapResearchEvidenceClass,
): "declared" | "observed" | "inferred" {
  if (evidenceClass === "declared") return "declared";
  if (evidenceClass === "observed" || evidenceClass === "verified_feedback") return "observed";
  return "inferred";
}

export function summarizeStyleTags(input: {
  sport?: string;
  tags: string[];
  evidenceClass: FitMapResearchEvidenceClass;
}): {
  sport: string;
  knownTags: string[];
  unknownTags: string[];
  evidenceKind: "declared" | "observed" | "inferred";
  usableForAlignment: boolean;
} {
  const sport = (input.sport ?? "football").trim().toLowerCase() || "football";
  const knownTags: string[] = [];
  const unknownTags: string[] = [];
  for (const tag of input.tags) {
    const normalized = normalizeStyleTag(tag);
    if (!normalized) continue;
    if (sport === "football" && isKnownFootballStyleTag(normalized)) {
      knownTags.push(normalized);
    } else if (sport !== "football") {
      knownTags.push(normalized);
    } else {
      unknownTags.push(normalized);
    }
  }
  const evidenceKind = classifyStyleEvidence(input.evidenceClass);
  return {
    sport,
    knownTags: [...new Set(knownTags)],
    unknownTags: [...new Set(unknownTags)],
    evidenceKind,
    usableForAlignment: evidenceKind !== "inferred" && input.evidenceClass !== "unverified",
  };
}
