import { and, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { demoWalkthroughSteps } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { getAudiencePitch, getDemoRouteMap } from "./demo-route-map";
import type { DemoAudience, SeedDemoWalkthroughResult } from "./types";

export interface SeedDemoWalkthroughInput {
  sessionId: string;
  audience?: DemoAudience;
}

export async function seedDemoWalkthrough(
  db: DbClient,
  input: SeedDemoWalkthroughInput,
): Promise<SeedDemoWalkthroughResult> {
  assertDemoMutationAllowed();

  const routeMap = getDemoRouteMap();
  const audience = input.audience ?? "general";
  const now = new Date();
  let created = 0;
  let updated = 0;

  const existingSteps = await db
    .select()
    .from(demoWalkthroughSteps)
    .where(eq(demoWalkthroughSteps.sessionId, input.sessionId));

  for (const step of routeMap) {
    const match = existingSteps.find((row) => row.stepKey === step.stepKey);
    const audiencePitch =
      getAudiencePitch(step.stepKey, audience) ?? step.audiencePitch.general;

    if (match) {
      await db
        .update(demoWalkthroughSteps)
        .set({
          stepOrder: step.stepOrder,
          title: step.title,
          routePath: step.routePath,
          audiencePitch,
          operatorNotes: step.operatorNotes,
          expectedState: step.expectedState,
          updatedAt: now,
        })
        .where(
          and(
            eq(demoWalkthroughSteps.id, match.id),
            eq(demoWalkthroughSteps.sessionId, input.sessionId),
          ),
        );
      updated++;
    } else {
      await db.insert(demoWalkthroughSteps).values({
        sessionId: input.sessionId,
        stepKey: step.stepKey,
        stepOrder: step.stepOrder,
        title: step.title,
        routePath: step.routePath,
        audiencePitch,
        operatorNotes: step.operatorNotes,
        expectedState: step.expectedState,
        status: "not_started",
        metadata: {},
        createdAt: now,
        updatedAt: now,
      });
      created++;
    }
  }

  return {
    sessionId: input.sessionId,
    stepCount: routeMap.length,
    created,
    updated,
  };
}
