import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { athletePassports, passportShareLinks } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import type { ShareLinkResult } from "./types";

export interface CreatePassportShareLinkInput {
  athleteId: string;
  passportId: string;
  audience?: "parent" | "coach" | "recruiter" | "sponsor" | "operator" | "demo";
  expiresAt?: Date;
  title?: string;
}

function generateShareToken(): string {
  return randomBytes(24).toString("base64url");
}

export async function createPassportShareLink(
  db: DbClient,
  input: CreatePassportShareLinkInput,
): Promise<ShareLinkResult> {
  assertDemoMutationAllowed();

  const [passport] = await db
    .select()
    .from(athletePassports)
    .where(
      and(
        eq(athletePassports.id, input.passportId),
        eq(athletePassports.athleteId, input.athleteId),
      ),
    )
    .limit(1);

  if (!passport) {
    throw new Error("Passport not found");
  }

  if (
    passport.status !== "published" &&
    passport.approvalStatus !== "approved"
  ) {
    throw new Error(
      "Passport must be published or approved before creating share links",
    );
  }

  const shareToken = generateShareToken();
  const audience = input.audience ?? "demo";

  const [row] = await db
    .insert(passportShareLinks)
    .values({
      athleteId: input.athleteId,
      passportId: input.passportId,
      shareToken,
      audience,
      status: "active",
      title: input.title ?? `Demo share — ${passport.displayName}`,
      expiresAt: input.expiresAt ?? null,
      createdByLabel: "Demo Operator",
      metadata: { createdVia: "passport-share-service" },
    })
    .returning({ id: passportShareLinks.id });

  return {
    shareLinkId: row!.id,
    shareToken,
    sharePath: `/passport/share/${shareToken}`,
    audience,
  };
}
