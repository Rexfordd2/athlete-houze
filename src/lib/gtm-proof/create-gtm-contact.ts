import { eq } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { gtmContacts } from "@/db/schema";
import { assertDemoMutationAllowed } from "@/lib/dev/mvp-guards";
import { buildContactKey } from "./normalize-contact-key";
import {
  BlankGtmContactError,
  type GtmContactResult,
  type GtmContactStatus,
  type GtmContactType,
  type GtmRelationshipStrength,
  type SafeGtmContact,
} from "./types";

export interface CreateGtmContactInput {
  contactType: GtmContactType;
  displayName?: string;
  organizationName?: string;
  roleTitle?: string;
  email?: string;
  phone?: string;
  location?: string;
  source?: string;
  status?: GtmContactStatus;
  relationshipStrength?: GtmRelationshipStrength;
  notes?: string;
}

export function toSafeGtmContact(
  row: typeof gtmContacts.$inferSelect,
): SafeGtmContact {
  return {
    id: row.id,
    contactKey: row.contactKey,
    contactType: row.contactType,
    displayName: row.displayName,
    organizationName: row.organizationName,
    roleTitle: row.roleTitle,
    location: row.location,
    source: row.source,
    status: row.status,
    relationshipStrength: row.relationshipStrength,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createGtmContact(
  db: DbClient,
  input: CreateGtmContactInput,
): Promise<GtmContactResult> {
  assertDemoMutationAllowed();

  const hasEmail = Boolean(input.email?.trim());
  const hasPhone = Boolean(input.phone?.trim());
  const hasName = Boolean(input.displayName?.trim());

  if (!hasName && !hasEmail && !hasPhone) {
    throw new BlankGtmContactError();
  }

  const displayName =
    input.displayName?.trim() ||
    input.email?.trim() ||
    input.phone?.trim() ||
    "Unknown Contact";

  const contactKey = buildContactKey({
    email: input.email,
    phone: input.phone,
    displayName,
    organizationName: input.organizationName,
  });

  const [existing] = await db
    .select()
    .from(gtmContacts)
    .where(eq(gtmContacts.contactKey, contactKey))
    .limit(1);

  const now = new Date();

  if (existing) {
    if (existing.status === "archived") {
      return {
        contactId: existing.id,
        contactKey: existing.contactKey,
        contactType: existing.contactType,
        status: existing.status,
        created: false,
        updated: false,
        contact: toSafeGtmContact(existing),
      };
    }

    await db
      .update(gtmContacts)
      .set({
        displayName,
        organizationName: input.organizationName ?? existing.organizationName,
        roleTitle: input.roleTitle ?? existing.roleTitle,
        email: input.email ?? existing.email,
        phone: input.phone ?? existing.phone,
        location: input.location ?? existing.location,
        source: input.source ?? existing.source,
        status: input.status ?? existing.status,
        relationshipStrength:
          input.relationshipStrength ?? existing.relationshipStrength,
        notes: input.notes ?? existing.notes,
        updatedAt: now,
      })
      .where(eq(gtmContacts.id, existing.id));

    const [updated] = await db
      .select()
      .from(gtmContacts)
      .where(eq(gtmContacts.id, existing.id))
      .limit(1);

    return {
      contactId: existing.id,
      contactKey: existing.contactKey,
      contactType: updated!.contactType,
      status: updated!.status,
      created: false,
      updated: true,
      contact: toSafeGtmContact(updated!),
    };
  }

  const [row] = await db
    .insert(gtmContacts)
    .values({
      contactKey,
      contactType: input.contactType,
      displayName,
      organizationName: input.organizationName ?? null,
      roleTitle: input.roleTitle ?? null,
      email: input.email ?? null,
      phone: input.phone ?? null,
      location: input.location ?? null,
      source: input.source ?? null,
      status: input.status ?? "new",
      relationshipStrength: input.relationshipStrength ?? null,
      notes: input.notes ?? null,
    })
    .returning();

  return {
    contactId: row!.id,
    contactKey: row!.contactKey,
    contactType: row!.contactType,
    status: row!.status,
    created: true,
    updated: false,
    contact: toSafeGtmContact(row!),
  };
}
