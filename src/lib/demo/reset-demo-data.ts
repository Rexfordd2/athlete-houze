import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import {
  demoFeedbackNotes,
  demoReadinessChecks,
  demoWalkthroughSteps,
} from "@/db/schema";
import { assertDemoMutationAllowed, assertDemoResetAllowed } from "@/lib/dev/mvp-guards";
import { seedDemoGtmProof } from "@/lib/gtm-proof";
import { seedDemoPilotProof } from "@/lib/pilot-proof";
import { createDemoSession } from "./create-demo-session";
import { runDemoReadinessChecks } from "./run-demo-readiness-checks";
import { seedDemoWalkthrough } from "./seed-demo-walkthrough";
import {
  InvalidResetConfirmationError,
  RESET_DEMO_CONFIRMATION,
} from "./types";
import type { ResetDemoDataResult } from "./types";
import { DEFAULT_DEMO_SESSION_KEY } from "./types";

export interface ResetDemoDataInput {
  confirm: string;
}

export async function resetDemoData(
  db: DbClient,
  input: ResetDemoDataInput,
): Promise<ResetDemoDataResult> {
  assertDemoMutationAllowed();
  assertDemoResetAllowed();

  if (input.confirm !== RESET_DEMO_CONFIRMATION) {
    throw new InvalidResetConfirmationError();
  }

  const session = await createDemoSession(db, {
    sessionKey: DEFAULT_DEMO_SESSION_KEY,
  });

  await db
    .delete(demoWalkthroughSteps)
    .where(eq(demoWalkthroughSteps.sessionId, session.sessionId));
  await db
    .delete(demoReadinessChecks)
    .where(eq(demoReadinessChecks.sessionId, session.sessionId));
  await db
    .delete(demoFeedbackNotes)
    .where(eq(demoFeedbackNotes.sessionId, session.sessionId));

  await seedDemoWalkthrough(db, { sessionId: session.sessionId });
  await seedDemoPilotProof(db);
  await seedDemoGtmProof(db);
  await runDemoReadinessChecks(db, { sessionId: session.sessionId });

  return {
    reset: true,
    archivedSessionCount: 0,
    reseeded: {
      pilotProof: true,
      gtmProof: true,
      walkthrough: true,
      readinessChecks: true,
    },
  };
}
