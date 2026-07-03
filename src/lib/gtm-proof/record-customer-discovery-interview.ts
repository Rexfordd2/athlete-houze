import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { customerDiscoveryInterviews } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { buildInterviewKey } from "./normalize-contact-key";
import {
  type DiscoveryInterviewResult,
  type DiscoveryInterviewSegment,
  type DiscoveryInterviewStatus,
  InvalidInterviewScoreError,
  type SafeDiscoveryInterview,
} from "./types";

export interface RecordCustomerDiscoveryInterviewInput {
  contactId?: string | null;
  segment: DiscoveryInterviewSegment;
  interviewDate?: string | null;
  status?: DiscoveryInterviewStatus;
  painScore?: number | null;
  willingnessToPayScore?: number | null;
  urgencyScore?: number | null;
  trustScore?: number | null;
  summary?: string | null;
  keyPains?: string[];
  objections?: string[];
  requestedFeatures?: string[];
  quotedLanguage?: string | null;
  followUpNeeded?: boolean;
  interviewKey?: string;
}

function validateScore(value: number | null | undefined, field: string): void {
  if (value == null) return;
  if (value < 1 || value > 5) {
    throw new InvalidInterviewScoreError(field);
  }
}

export function toSafeDiscoveryInterview(
  row: typeof customerDiscoveryInterviews.$inferSelect,
): SafeDiscoveryInterview {
  return {
    id: row.id,
    contactId: row.contactId,
    interviewKey: row.interviewKey,
    segment: row.segment,
    status: row.status,
    interviewDate: row.interviewDate,
    painScore: row.painScore,
    willingnessToPayScore: row.willingnessToPayScore,
    urgencyScore: row.urgencyScore,
    trustScore: row.trustScore,
    summary: row.summary,
    keyPains: (row.keyPains as string[]) ?? [],
    objections: (row.objections as string[]) ?? [],
    requestedFeatures: (row.requestedFeatures as string[]) ?? [],
    followUpNeeded: row.followUpNeeded,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function recordCustomerDiscoveryInterview(
  db: DbClient,
  input: RecordCustomerDiscoveryInterviewInput,
): Promise<DiscoveryInterviewResult> {
  assertDemoMutationAllowed();

  validateScore(input.painScore, "painScore");
  validateScore(input.willingnessToPayScore, "willingnessToPayScore");
  validateScore(input.urgencyScore, "urgencyScore");
  validateScore(input.trustScore, "trustScore");

  const interviewKey =
    input.interviewKey ??
    buildInterviewKey({
      contactId: input.contactId,
      segment: input.segment,
      interviewDate: input.interviewDate,
    });

  const [existing] = await db
    .select()
    .from(customerDiscoveryInterviews)
    .where(eq(customerDiscoveryInterviews.interviewKey, interviewKey))
    .limit(1);

  const now = new Date();
  const data = {
    contactId: input.contactId ?? null,
    segment: input.segment,
    status: input.status ?? "scheduled",
    interviewDate: input.interviewDate ?? null,
    painScore: input.painScore ?? null,
    willingnessToPayScore: input.willingnessToPayScore ?? null,
    urgencyScore: input.urgencyScore ?? null,
    trustScore: input.trustScore ?? null,
    summary: input.summary ?? null,
    keyPains: input.keyPains ?? [],
    objections: input.objections ?? [],
    requestedFeatures: input.requestedFeatures ?? [],
    quotedLanguage: input.quotedLanguage ?? null,
    followUpNeeded: input.followUpNeeded ?? false,
    updatedAt: now,
  };

  if (existing) {
    if (existing.status === "archived") {
      return {
        interviewId: existing.id,
        interviewKey: existing.interviewKey,
        segment: existing.segment,
        status: existing.status,
        created: false,
        updated: false,
        interview: toSafeDiscoveryInterview(existing),
      };
    }

    await db
      .update(customerDiscoveryInterviews)
      .set(data)
      .where(eq(customerDiscoveryInterviews.id, existing.id));

    const [updated] = await db
      .select()
      .from(customerDiscoveryInterviews)
      .where(eq(customerDiscoveryInterviews.id, existing.id))
      .limit(1);

    return {
      interviewId: existing.id,
      interviewKey: existing.interviewKey,
      segment: updated!.segment,
      status: updated!.status,
      created: false,
      updated: true,
      interview: toSafeDiscoveryInterview(updated!),
    };
  }

  const [row] = await db
    .insert(customerDiscoveryInterviews)
    .values({
      interviewKey,
      ...data,
    })
    .returning();

  return {
    interviewId: row!.id,
    interviewKey: row!.interviewKey,
    segment: row!.segment,
    status: row!.status,
    created: true,
    updated: false,
    interview: toSafeDiscoveryInterview(row!),
  };
}
