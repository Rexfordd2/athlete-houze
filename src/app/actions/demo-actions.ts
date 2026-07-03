"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import {
  assertDemoMutationAllowed,
  assertDemoResetAllowed,
  redactProductionError,
} from "@/lib/dev/mvp-guards";
import {
  prepareDemo,
  recordDemoFeedback,
  resetDemoData,
  runDemoReadinessChecks,
  createDemoSession,
  DEFAULT_DEMO_SESSION_KEY,
  RESET_DEMO_CONFIRMATION,
} from "@/lib/demo";
import type {
  DemoAudience,
  DemoFeedbackSentiment,
} from "@/lib/demo";

function revalidateDemo() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/demo");
}

export async function prepareDemoAction() {
  try {
    assertDemoMutationAllowed();
    const result = await prepareDemo(db);
    revalidateDemo();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Prepare demo failed"),
    };
  }
}

export async function runDemoReadinessChecksAction(
  sessionKey: string = DEFAULT_DEMO_SESSION_KEY,
) {
  try {
    assertDemoMutationAllowed();
    const session = await createDemoSession(db, { sessionKey });
    const result = await runDemoReadinessChecks(db, {
      sessionId: session.sessionId,
    });
    revalidateDemo();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Readiness checks failed"),
    };
  }
}

export async function resetDemoDataAction(confirm: string) {
  try {
    assertDemoMutationAllowed();
    assertDemoResetAllowed();
    if (confirm !== RESET_DEMO_CONFIRMATION) {
      return {
        success: false as const,
        error: "Reset requires typing RESET_DEMO_DATA exactly",
      };
    }
    const result = await resetDemoData(db, { confirm });
    revalidateDemo();
    return { success: true as const, ...result };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Demo reset failed"),
    };
  }
}

export async function recordDemoFeedbackAction(input: {
  sessionKey?: string;
  audience?: DemoAudience;
  sentiment?: DemoFeedbackSentiment;
  note: string;
  followUpNeeded?: boolean;
}) {
  try {
    assertDemoMutationAllowed();
    if (!input.note?.trim()) {
      return {
        success: false as const,
        error: "Feedback note cannot be blank",
      };
    }
    const result = await recordDemoFeedback(db, input);
    revalidateDemo();
    return { success: true as const, ...result };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("mostly sensitive") || message.includes("rejected")) {
      return { success: false as const, error: message };
    }
    if (message.includes("Demo session required")) {
      return { success: false as const, error: message };
    }
    return {
      success: false as const,
      error: redactProductionError(err, "Record feedback failed"),
    };
  }
}
