import { NextResponse } from "next/server";
import { createDevSeedRecruitingBoardSession } from "@/lib/recruiting-board/dev-seed-session";
import { buildSessionResumeSummary } from "@/lib/recruiting-board/session-resume";
import { gatePackageForClient } from "@/lib/recruiting-board/safety-gates";
import { recruitingBoardStoreErrorResponse } from "@/lib/recruiting-board/session-store-http";
import {
  assertRecruitingBoardDevSeedEnabled,
  RecruitingBoardDevSeedBlockedError,
  redactErrorForClient,
} from "@/lib/dev/mvp-guards";

/** Dev/demo helper: create a completed recruiting board session without running Python. */
export async function GET() {
  try {
    assertRecruitingBoardDevSeedEnabled();
  } catch (error) {
    const status = error instanceof RecruitingBoardDevSeedBlockedError ? 404 : 403;
    return NextResponse.json({ error: redactErrorForClient(error) }, { status });
  }

  try {
    const session = await createDevSeedRecruitingBoardSession();

    return NextResponse.json({
      isDevDemo: true,
      sessionId: session.id,
      resume: buildSessionResumeSummary(session),
      package: gatePackageForClient(
        session.id,
        session.status,
        session.stage,
        session.package,
        session.verifications,
        session.error,
        session.weeklyTracker,
        session.targetStatuses,
        true,
      ),
      message:
        "Dev demo recruiting board created. Store sessionId in local resume storage or open the board with ?session=.",
    });
  } catch (error) {
    return recruitingBoardStoreErrorResponse(error, "Could not create dev seed session.");
  }
}
