import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { athletePassports, passportShareLinks } from "@/db/schema";
import {
  isPassportShareUsable,
  SHARE_REVIEW_REQUIRED_MESSAGE,
} from "./approved-share-scope";
import { assertPassportMutationAllowed } from "./passport-mutation-guard";
import type { PassportActor, ShareLinkResult } from "./types";

export const SHARE_EXPIRY_DAY_OPTIONS = [7, 30, 90] as const;

export class PassportShareLinkError extends Error {
  readonly name = "PassportShareLinkError";
  readonly httpStatus = 422 as const;

  constructor(message: string) {
    super(message);
  }
}

export function resolveShareExpiresAt(input: {
  expiresAt?: Date | string | null;
  expiresInDays?: number | null;
}): Date | undefined {
  if (input.expiresAt) {
    const date =
      input.expiresAt instanceof Date
        ? input.expiresAt
        : new Date(input.expiresAt);
    if (Number.isNaN(date.getTime())) {
      throw new Error("Share expiry is invalid");
    }
    if (date.getTime() <= Date.now()) {
      throw new Error("Share expiry must be in the future");
    }
    const max = Date.now() + 90 * 24 * 60 * 60 * 1000;
    if (date.getTime() > max) {
      throw new Error("Share expiry cannot exceed 90 days");
    }
    return date;
  }
  if (input.expiresInDays == null) return undefined;
  if (
    !SHARE_EXPIRY_DAY_OPTIONS.includes(
      input.expiresInDays as (typeof SHARE_EXPIRY_DAY_OPTIONS)[number],
    )
  ) {
    throw new Error("Share expiry must be 7, 30, or 90 days");
  }
  return new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000);
}

export interface CreatePassportShareLinkInput {
  athleteId: string;
  passportId: string;
  audience: "parent" | "coach" | "recruiter" | "sponsor" | "operator" | "demo";
  expiresAt?: Date;
  title?: string;
  actor?: PassportActor;
}

function generateShareToken(): string {
  return randomBytes(24).toString("base64url");
}

export async function createPassportShareLink(
  db: DbClient,
  input: CreatePassportShareLinkInput,
): Promise<ShareLinkResult> {
  assertPassportMutationAllowed(input.actor);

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

  if (passport.approvalStatus === "rejected") {
    throw new PassportShareLinkError("Rejected passport cannot create share links");
  }

  if (passport.status === "archived") {
    throw new PassportShareLinkError("Archived passport cannot create share links");
  }

  if (passport.status !== "published") {
    throw new PassportShareLinkError("Passport must be published before creating share links");
  }

  if (
    passport.visibility !== "private_share" &&
    passport.visibility !== "public_demo"
  ) {
    throw new PassportShareLinkError(
      "Passport visibility must be private_share or public_demo before creating share links",
    );
  }

  if (passport.humanReviewRequired && passport.approvalStatus !== "approved") {
    throw new PassportShareLinkError("Passport must be approved before creating share links");
  }

  const shareGate = isPassportShareUsable(passport);
  if (!shareGate.usable) {
    throw new PassportShareLinkError(
      shareGate.reason === "review_required"
        ? SHARE_REVIEW_REQUIRED_MESSAGE
        : "Passport is not usable for sharing",
    );
  }

  if (!input.audience) {
    throw new Error("Share audience must be selected explicitly");
  }

  const shareToken = generateShareToken();
  const audience = input.audience;

  const [row] = await db
    .insert(passportShareLinks)
    .values({
      athleteId: input.athleteId,
      passportId: input.passportId,
      shareToken,
      audience,
      status: "active",
      title: input.title ?? `${passport.displayName} — ${audience} share`,
      expiresAt: input.expiresAt ?? null,
      createdByLabel: input.actor?.label ?? "Demo Operator",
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
