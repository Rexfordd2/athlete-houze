import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { demoSessions } from "@/db/schema";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import type { CreateDemoSessionInput, CreateDemoSessionResult } from "./types";
import {
  DEFAULT_DEMO_SESSION_KEY,
  DEFAULT_DEMO_SESSION_TITLE,
} from "./types";

export async function createDemoSession(
  db: DbClient,
  input: CreateDemoSessionInput = {},
): Promise<CreateDemoSessionResult> {
  assertDemoMutationAllowed();

  const sessionKey = input.sessionKey ?? DEFAULT_DEMO_SESSION_KEY;
  const title = input.title ?? DEFAULT_DEMO_SESSION_TITLE;
  const audience = input.audience ?? "general";
  const demoAthleteId = input.demoAthleteId ?? DEMO_ATHLETE_ID;
  const now = new Date();

  const [existing] = await db
    .select()
    .from(demoSessions)
    .where(eq(demoSessions.sessionKey, sessionKey))
    .limit(1);

  if (existing) {
    if (
      existing.status === "draft" ||
      existing.status === "ready" ||
      existing.status === "archived"
    ) {
      await db
        .update(demoSessions)
        .set({
          title,
          audience,
          demoAthleteId,
          status: "draft",
          readinessScore: 0,
          readinessBreakdown: {},
          updatedAt: now,
        })
        .where(eq(demoSessions.id, existing.id));

      return {
        sessionId: existing.id,
        sessionKey,
        created: false,
        updated: true,
      };
    }

    return {
      sessionId: existing.id,
      sessionKey,
      created: false,
      updated: false,
    };
  }

  const [inserted] = await db
    .insert(demoSessions)
    .values({
      sessionKey,
      title,
      audience,
      demoAthleteId,
      status: "draft",
      readinessScore: 0,
      readinessBreakdown: {},
      metadata: { source: "demo-service" },
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: demoSessions.id });

  return {
    sessionId: inserted.id,
    sessionKey,
    created: true,
    updated: false,
  };
}
