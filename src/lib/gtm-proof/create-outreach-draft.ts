import type { DbClient } from "@/db/client";
import { outreachDrafts } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { sanitizeOutreachLanguage } from "./sanitize-outreach-language";
import {
  type OutreachAudience,
  type OutreachChannel,
  type OutreachDraftResult,
  type OutreachDraftType,
  type SafeOutreachDraft,
  UnsafeOutreachLanguageError,
} from "./types";

export interface CreateOutreachDraftInput {
  contactId?: string | null;
  partnerId?: string | null;
  audience: OutreachAudience;
  draftType: OutreachDraftType;
  channel: OutreachChannel;
  title: string;
  body: string;
}

export function toSafeOutreachDraft(
  row: typeof outreachDrafts.$inferSelect,
): SafeOutreachDraft {
  return {
    id: row.id,
    contactId: row.contactId,
    partnerId: row.partnerId,
    audience: row.audience,
    draftType: row.draftType,
    channel: row.channel,
    title: row.title,
    body: row.body,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createOutreachDraft(
  db: DbClient,
  input: CreateOutreachDraftInput,
): Promise<OutreachDraftResult> {
  assertDemoMutationAllowed();

  const titleResult = sanitizeOutreachLanguage(input.title);
  const bodyResult = sanitizeOutreachLanguage(input.body);

  if (titleResult.rejected || bodyResult.rejected) {
    throw new UnsafeOutreachLanguageError();
  }

  const [row] = await db
    .insert(outreachDrafts)
    .values({
      contactId: input.contactId ?? null,
      partnerId: input.partnerId ?? null,
      audience: input.audience,
      draftType: input.draftType,
      channel: input.channel,
      title: titleResult.text,
      body: bodyResult.text,
      status: "draft",
      metadata: {
        sanitized: titleResult.hadUnsafeLanguage || bodyResult.hadUnsafeLanguage,
      },
    })
    .returning();

  return {
    draftId: row!.id,
    audience: row!.audience,
    draftType: row!.draftType,
    status: row!.status,
    created: true,
    draft: toSafeOutreachDraft(row!),
  };
}

export async function findOutreachDraftByKey(
  db: DbClient,
  draftKey: string,
): Promise<typeof outreachDrafts.$inferSelect | null> {
  const rows = await db.select().from(outreachDrafts);
  const match = rows.find(
    (r) => (r.metadata as { draftKey?: string })?.draftKey === draftKey,
  );
  return match ?? null;
}

export async function createOutreachDraftIdempotent(
  db: DbClient,
  input: CreateOutreachDraftInput & { draftKey: string },
): Promise<OutreachDraftResult> {
  const existing = await findOutreachDraftByKey(db, input.draftKey);
  if (existing) {
    return {
      draftId: existing.id,
      audience: existing.audience,
      draftType: existing.draftType,
      status: existing.status,
      created: false,
      draft: toSafeOutreachDraft(existing),
    };
  }

  const titleResult = sanitizeOutreachLanguage(input.title);
  const bodyResult = sanitizeOutreachLanguage(input.body);

  if (titleResult.rejected || bodyResult.rejected) {
    throw new UnsafeOutreachLanguageError();
  }

  const [row] = await db
    .insert(outreachDrafts)
    .values({
      contactId: input.contactId ?? null,
      partnerId: input.partnerId ?? null,
      audience: input.audience,
      draftType: input.draftType,
      channel: input.channel,
      title: titleResult.text,
      body: bodyResult.text,
      status: "draft",
      metadata: {
        draftKey: input.draftKey,
        sanitized: titleResult.hadUnsafeLanguage || bodyResult.hadUnsafeLanguage,
      },
    })
    .returning();

  return {
    draftId: row!.id,
    audience: row!.audience,
    draftType: row!.draftType,
    status: row!.status,
    created: true,
    draft: toSafeOutreachDraft(row!),
  };
}
