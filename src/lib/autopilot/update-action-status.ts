import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { autopilotActions } from "@/db/schema";
import type { ActionStatus } from "./action-schemas";

export async function updateAutopilotActionStatus(
  db: DbClient,
  actionId: string,
  status: ActionStatus,
): Promise<void> {
  if (status === "completed") {
    throw new Error(
      "Invalid status: completion must go through completeAutopilotAction",
    );
  }

  await db
    .update(autopilotActions)
    .set({ status, updatedAt: new Date() })
    .where(eq(autopilotActions.id, actionId));
}
