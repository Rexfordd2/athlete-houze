import { and, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { passportShareLinks } from "@/db/schema";
import {
  assertDemoMutationAllowed,
} from "@/lib/dev/mvp-guards";

export interface RevokePassportShareLinkInput {
  athleteId: string;
  shareLinkId: string;
}

export interface RevokePassportShareLinkResult {
  shareLinkId: string;
  status: "revoked";
}

export async function revokePassportShareLink(
  db: DbClient,
  input: RevokePassportShareLinkInput,
): Promise<RevokePassportShareLinkResult> {
  assertDemoMutationAllowed();

  const [existing] = await db
    .select()
    .from(passportShareLinks)
    .where(
      and(
        eq(passportShareLinks.id, input.shareLinkId),
        eq(passportShareLinks.athleteId, input.athleteId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new Error("Share link not found");
  }

  if (existing.status === "revoked") {
    return { shareLinkId: existing.id, status: "revoked" };
  }

  await db
    .update(passportShareLinks)
    .set({
      status: "revoked",
      updatedAt: new Date(),
      metadata: {
        ...(typeof existing.metadata === "object" && existing.metadata
          ? (existing.metadata as Record<string, unknown>)
          : {}),
        revokedVia: "passport-revoke-service",
        revokedAt: new Date().toISOString(),
      },
    })
    .where(eq(passportShareLinks.id, existing.id));

  return { shareLinkId: existing.id, status: "revoked" };
}
