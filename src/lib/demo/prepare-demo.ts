import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { demoSessions } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { seedDemoGtmProof } from "@/lib/gtm-proof";
import { seedDemoPilotProof } from "@/lib/pilot-proof";
import { createDemoSession } from "./create-demo-session";
import { runDemoReadinessChecks } from "./run-demo-readiness-checks";
import { seedDemoWalkthrough } from "./seed-demo-walkthrough";
import type { PrepareDemoResult } from "./types";
import { DEFAULT_DEMO_SESSION_KEY } from "./types";

export async function prepareDemo(
  db: DbClient,
  sessionKey: string = DEFAULT_DEMO_SESSION_KEY,
): Promise<PrepareDemoResult> {
  assertDemoMutationAllowed();

  const session = await createDemoSession(db, { sessionKey });

  await seedDemoWalkthrough(db, { sessionId: session.sessionId });

  await seedDemoPilotProof(db);
  await seedDemoGtmProof(db);

  const readiness = await runDemoReadinessChecks(db, {
    sessionId: session.sessionId,
  });

  await db
    .update(demoSessions)
    .set({
      status: readiness.blockingFailures.length === 0 ? "ready" : "draft",
      updatedAt: new Date(),
    })
    .where(eq(demoSessions.id, session.sessionId));

  return {
    sessionId: session.sessionId,
    sessionKey,
    walkthroughSeeded: true,
    pilotProofSeeded: true,
    gtmProofSeeded: true,
    readinessChecksRun: true,
    readinessScore: readiness.overallReadinessScore,
  };
}
