import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { demoFeedbackNotes, demoSessions } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import {
  BlankDemoFeedbackError,
} from "./types";
import type {
  RecordDemoFeedbackInput,
  RecordDemoFeedbackResult,
} from "./types";
import { DEFAULT_DEMO_SESSION_KEY } from "./types";

export async function recordDemoFeedback(
  db: DbClient,
  input: RecordDemoFeedbackInput,
): Promise<RecordDemoFeedbackResult> {
  assertDemoMutationAllowed();

  const note = input.note?.trim();
  if (!note) {
    throw new BlankDemoFeedbackError();
  }

  const sessionKey = input.sessionKey ?? DEFAULT_DEMO_SESSION_KEY;
  const [session] = await db
    .select({ id: demoSessions.id })
    .from(demoSessions)
    .where(eq(demoSessions.sessionKey, sessionKey))
    .limit(1);

  const now = new Date();
  const [inserted] = await db
    .insert(demoFeedbackNotes)
    .values({
      sessionId: session?.id ?? null,
      audience: input.audience ?? "general",
      sentiment: input.sentiment ?? "neutral",
      note,
      followUpNeeded: input.followUpNeeded ?? false,
      metadata: {},
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: demoFeedbackNotes.id });

  return {
    noteId: inserted.id,
    created: true,
  };
}
