import "server-only";

import { writeAthleteCsvForSession } from "./athlete-csv";
import type {
  RecruitingEngineBuildRequest,
} from "./recruiting-engine-contract";
import {
  intakeToEngineBuildRequest,
} from "./recruiting-engine-contract";
import { loadSession } from "./session-store";
import type { RecruitingIntakeInput } from "./types";
import type {
  RecruitingEngineAdapter,
  RecruitingEngineBuildContext,
  RecruitingEngineBuildOutcome,
} from "./recruiting-engine-adapter.types";
import {
  buildEngineFailureFromMessage,
  buildEngineSuccess,
} from "./recruiting-engine-adapter.types";

function intakeFromBuildRequest(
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

export const localRecruitingEngineAdapter: RecruitingEngineAdapter = {
  mode: "local",

  async buildPackage(
    request: RecruitingEngineBuildRequest,
    context: RecruitingEngineBuildContext,
  ): Promise<RecruitingEngineBuildOutcome> {
    const onLog = context.onLog;
    const intake = intakeFromBuildRequest(request);

    try {
      await onLog?.("Saving your recruiting details.");
      const csvRelativePath = await writeAthleteCsvForSession(
        context.sessionId,
        intake,
      );
      await onLog?.("Athlete profile saved.");
      await onLog?.("Backing up contact data.");
      await onLog?.("Building your opportunity map (this can take a few minutes).");

      const { runWeeklyPackageWorkflow } = await import("./engine-runner");
      await runWeeklyPackageWorkflow(csvRelativePath, onLog);

      await onLog?.("Reading your weekly package.");
      const { parseWeeklyPackageFromDir } = await import("./parse-weekly-package");
      const pkg = await parseWeeklyPackageFromDir();

      return buildEngineSuccess(pkg);
    } catch {
      return buildEngineFailureFromMessage(
        "We could not finish your recruiting board build. Try again with broader states or levels.",
        "RECRUITING_ENGINE_LOCAL_BUILD_FAILED",
        true,
      );
    }
  },
};

export function intakeToLocalEngineRequest(
  intake: RecruitingIntakeInput,
): RecruitingEngineBuildRequest {
  return intakeToEngineBuildRequest(intake);
}

export async function loadSessionIntakeForBuild(
  sessionId: string,
): Promise<RecruitingIntakeInput | null> {
  const session = await loadSession(sessionId);
  return session?.intake ?? null;
}
