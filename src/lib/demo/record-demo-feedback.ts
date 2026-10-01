import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { demoFeedbackNotes, demoSessions } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { sanitizeDemoFeedbackNote } from "./sanitize-demo-feedback";
import {
  BlankDemoFeedbackError,
  DemoFeedbackRejectedError,
  DemoSessionRequiredError,
} from "./types";
import type {
  RecordDemoFeedbackInput,
  RecordDemoFeedbackResult,
  SafeDemoFeedbackNote,
} from "./types";
import { DEFAULT_DEMO_SESSION_KEY } from "./types";

function toSafeFeedbackRow(
  row: typeof demoFeedbackNotes.$inferSelect,
): SafeDemoFeedbackNote {
  const { sanitized } = sanitizeDemoFeedbackNote(row.note);
  return {
    id: row.id,
    audience: row.audience,
    sentiment: row.sentiment,
    note: sanitized,
    followUpNeeded: row.followUpNeeded,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function recordDemoFeedback(
  db: DbClient,
  input: RecordDemoFeedbackInput,
): Promise<RecordDemoFeedbackResult> {
  assertDemoMutationAllowed();

  const rawNote = input.note?.trim();
  if (!rawNote) {
    throw new BlankDemoFeedbackError();
  }

  const sessionKey = input.sessionKey ?? DEFAULT_DEMO_SESSION_KEY;
  const [session] = await db
    .select({ id: demoSessions.id })
    .from(demoSessions)
    .where(eq(demoSessions.sessionKey, sessionKey))
    .limit(1);

  if (!session) {
    throw new DemoSessionRequiredError(sessionKey);
  }

  const sanitizedResult = sanitizeDemoFeedbackNote(rawNote);
  if (sanitizedResult.rejected) {
    throw new DemoFeedbackRejectedError(
      sanitizedResult.reason ?? "Feedback note rejected",
    );
  }

  const now = new Date();
  const [inserted] = await db
    .insert(demoFeedbackNotes)
    .values({
      sessionId: session.id,
      audience: input.audience ?? "general",
      sentiment: input.sentiment ?? "neutral",
      note: sanitizedResult.sanitized,
      followUpNeeded: input.followUpNeeded ?? false,
      metadata: {},
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  return {
    noteId: inserted.id,
    created: true,
    feedback: toSafeFeedbackRow(inserted),
  };
}

export { toSafeFeedbackRow };
