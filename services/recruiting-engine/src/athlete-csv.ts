import { copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildAthleteCsvContent } from "@/lib/recruiting-board/athlete-csv";
import type { RecruitingEngineBuildRequest } from "@/lib/recruiting-board/recruiting-engine-contract";
import type { RecruitingIntakeInput } from "@/lib/recruiting-board/types";

function buildRequestToIntake(
  request: RecruitingEngineBuildRequest,
): RecruitingIntakeInput {
  return {
    athleteId: request.athlete_id,
    position: request.position,
    gradYear: request.grad_year,
    currentLevel: request.current_level,
    desiredLevels: request.desired_levels,
    statesRegions: request.states_regions,
    countryPreference: request.country_preference,
    footballType: request.football_type,
    radiusMiles: request.radius_miles,
    academicGpaOptional: request.academic_gpa_optional,
    filmLinkOptional: request.film_link_optional,
    profileLinkOptional: request.profile_link_optional,
    urgency: request.urgency,
    notes: request.notes,
  };
}

export function resolveJobWorkDir(workRoot: string, jobId: string): string {
  return path.join(workRoot, "jobs", jobId);
}

export interface WrittenJobAthleteCsv {
  /** Absolute path in the service-local work directory. */
  workAbsolutePath: string;
  /**
   * Engine-relative path for `--athlete-csv`.
   * Prefer this on Windows so shell-spawned Python does not split on spaces
   * in absolute repo paths (e.g. "Athlete Houze").
   */
  engineRelativePath: string;
}

/**
 * Writes an engine-compatible athlete CSV into the service-local job folder
 * and mirrors it under the engine `data/athletes/` directory for CLI use.
 */
export async function writeJobAthleteCsv(
  workRoot: string,
  engineRoot: string,
  jobId: string,
  request: RecruitingEngineBuildRequest,
): Promise<WrittenJobAthleteCsv> {
  const jobDir = resolveJobWorkDir(workRoot, jobId);
  await mkdir(jobDir, { recursive: true });
  const workAbsolutePath = path.join(jobDir, "athlete.csv");
  const content = buildAthleteCsvContent(buildRequestToIntake(request));
  await writeFile(workAbsolutePath, content, "utf8");

  const engineRelativePath = path.posix.join(
    "data",
    "athletes",
    `job_${jobId}.csv`,
  );
  const engineAbsolutePath = path.join(engineRoot, "data", "athletes", `job_${jobId}.csv`);
  await mkdir(path.dirname(engineAbsolutePath), { recursive: true });
  await copyFile(workAbsolutePath, engineAbsolutePath);

  return { workAbsolutePath, engineRelativePath };
}
