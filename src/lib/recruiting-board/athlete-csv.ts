import "server-only";

import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import type { RecruitingIntakeInput } from "./types";

const ATHLETE_CSV_FIELDS = [
  "athlete_id",
  "athlete_name_optional",
  "position",
  "grad_year",
  "current_level",
  "desired_levels",
  "states_regions",
  "country_preference",
  "football_type",
  "radius_miles",
  "academic_gpa_optional",
  "film_link_optional",
  "profile_link_optional",
  "urgency",
  "notes",
] as const;

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function intakeToCsvRow(intake: RecruitingIntakeInput): Record<string, string> {
  return {
    athlete_id: intake.athleteId,
    athlete_name_optional: intake.athleteNameOptional ?? "",
    position: intake.position,
    grad_year: intake.gradYear,
    current_level: intake.currentLevel,
    desired_levels: intake.desiredLevels.join(","),
    states_regions: intake.statesRegions.join(","),
    country_preference: intake.countryPreference,
    football_type: intake.footballType,
    radius_miles: intake.radiusMiles != null ? String(intake.radiusMiles) : "",
    academic_gpa_optional: intake.academicGpaOptional ?? "",
    film_link_optional: intake.filmLinkOptional ?? "",
    profile_link_optional: intake.profileLinkOptional ?? "",
    urgency: intake.urgency,
    notes:
      intake.notes ??
      "Web intake — public recruiting details only. No private contact info.",
  };
}

export function buildAthleteCsvContent(intake: RecruitingIntakeInput): string {
  const row = intakeToCsvRow(intake);
  const header = ATHLETE_CSV_FIELDS.join(",");
  const values = ATHLETE_CSV_FIELDS.map((field) =>
    escapeCsvCell(row[field] ?? ""),
  ).join(",");
  return `${header}\n${values}\n`;
}

export function getEngineRoot(): string {
  return path.join(process.cwd(), "tools", "football-contact-engine");
}

export function getAthleteCsvRelativePath(sessionId: string): string {
  return path.join("data", "athletes", `web_${sessionId}.csv`);
}

export async function writeAthleteCsvForSession(
  sessionId: string,
  intake: RecruitingIntakeInput,
): Promise<string> {
  const engineRoot = getEngineRoot();
  const relativePath = getAthleteCsvRelativePath(sessionId);
  const absolutePath = path.join(engineRoot, relativePath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  const content = buildAthleteCsvContent(intake);
  await writeFile(absolutePath, content, "utf8");
  return relativePath.replace(/\\/g, "/");
}
