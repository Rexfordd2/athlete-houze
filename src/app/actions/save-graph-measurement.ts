"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { athleteGraphAttributeDefinitions } from "@/db/schema/athlete-graph";
import { createObservation } from "@/lib/athlete-graph/progressive-repository";
import { graphAudienceForRelationship } from "@/lib/athlete-graph/graph-tabs";
import {
  findGraphSelfReportedField,
  type GraphSelfReportedField,
} from "@/lib/athlete-graph/self-reported-fields";
import { EXPECTED_ATHLETE_CHANGED_MESSAGE } from "@/lib/auth/expected-athlete";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { canWriteAthleteResource } from "@/lib/auth/athlete-authorization";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { isSafeHttpUrl } from "@/lib/recruiting-board/safety-gates";

type SaveGraphMeasurementResult =
  | { success: true }
  | { success: false; error: string };

type DefinitionRow = {
  id: string;
  valueType: string;
  unit: string | null;
  defaultVisibility:
    | "athlete_private"
    | "athlete_and_guardian"
    | "support_team"
    | "coach_relevant"
    | "share_safe_passport"
    | "operator_only";
};

function catalogValueType(field: GraphSelfReportedField) {
  if (field.kind === "number") return "number" as const;
  if (field.kind === "ordinal") return "ordinal" as const;
  return "text" as const;
}

async function ensureSelfReportedDefinition(
  field: GraphSelfReportedField,
): Promise<DefinitionRow | null> {
  const [existing] = await db
    .select({
      id: athleteGraphAttributeDefinitions.id,
      valueType: athleteGraphAttributeDefinitions.valueType,
      unit: athleteGraphAttributeDefinitions.unit,
      defaultVisibility: athleteGraphAttributeDefinitions.defaultVisibility,
    })
    .from(athleteGraphAttributeDefinitions)
    .where(
      and(
        eq(athleteGraphAttributeDefinitions.domain, field.domain),
        eq(athleteGraphAttributeDefinitions.attributeKey, field.attributeKey),
        eq(athleteGraphAttributeDefinitions.isActive, true),
      ),
    )
    .limit(1);
  if (existing) return existing;

  const [created] = await db
    .insert(athleteGraphAttributeDefinitions)
    .values({
      domain: field.domain,
      attributeKey: field.attributeKey,
      label: field.label,
      description: "Athlete-reported progressive field",
      valueType: catalogValueType(field),
      unit: field.unit,
      ordinalLabels: field.kind === "ordinal" ? [...field.options] : null,
      isActive: true,
      sortOrder: 80,
      defaultVisibility:
        field.group === "academics" || field.group === "voice"
          ? "athlete_and_guardian"
          : field.group === "film"
            ? "coach_relevant"
            : "support_team",
    })
    .onConflictDoNothing()
    .returning({
      id: athleteGraphAttributeDefinitions.id,
      valueType: athleteGraphAttributeDefinitions.valueType,
      unit: athleteGraphAttributeDefinitions.unit,
      defaultVisibility: athleteGraphAttributeDefinitions.defaultVisibility,
    });
  if (created) return created;

  const [retry] = await db
    .select({
      id: athleteGraphAttributeDefinitions.id,
      valueType: athleteGraphAttributeDefinitions.valueType,
      unit: athleteGraphAttributeDefinitions.unit,
      defaultVisibility: athleteGraphAttributeDefinitions.defaultVisibility,
    })
    .from(athleteGraphAttributeDefinitions)
    .where(
      and(
        eq(athleteGraphAttributeDefinitions.domain, field.domain),
        eq(athleteGraphAttributeDefinitions.attributeKey, field.attributeKey),
      ),
    )
    .limit(1);
  return retry ?? null;
}

/**
 * Save one self-reported measurement as a canonical observation.
 *
 * The athlete is resolved from the signed-in user, never from the form, and the
 * write requires real `progressive_profile` write scope. Guardians may report on
 * behalf of a linked athlete; coaches and trainers cannot.
 */
export async function saveGraphMeasurementAction(
  fieldId: string,
  rawValue: string,
  expectedAthleteId?: string,
  extras?: { observedOn?: string; testingMethod?: string },
): Promise<SaveGraphMeasurementResult> {
  const field = findGraphSelfReportedField(fieldId);
  if (!field) {
    return { success: false, error: "That field is not editable here." };
  }

  const access = await requirePageAthleteAccess({ resource: "progressive_profile" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    return { success: false, error: "Not available on this account." };
  }
  if (expectedAthleteId && expectedAthleteId !== access.athleteId) {
    return { success: false, error: EXPECTED_ATHLETE_CHANGED_MESSAGE };
  }
  if (!canWriteAthleteResource(access.relationship, "progressive_profile")) {
    return {
      success: false,
      error: "Your access to this athlete does not allow editing their profile.",
    };
  }

  const definition = await ensureSelfReportedDefinition(field);
  if (!definition) {
    return {
      success: false,
      error: "This measurement is not configured yet. Nothing was saved.",
    };
  }

  const value = rawValue.trim();
  if (!value) {
    return { success: false, error: "Enter a value before saving." };
  }

  let valueNumber: number | null = null;
  let valueOrdinal: number | null = null;
  let valueText: string | null = null;

  if (field.kind === "number") {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < field.min || parsed > field.max) {
      return {
        success: false,
        error: `Enter a ${field.label.toLowerCase()} between ${field.min} and ${field.max} ${field.unit}.`,
      };
    }
    valueNumber = parsed;
  } else if (field.kind === "ordinal") {
    const index = field.options.indexOf(value);
    if (index < 0) {
      return { success: false, error: "Choose one of the listed options." };
    }
    valueOrdinal = index;
  } else if (field.kind === "url") {
    if (!isSafeHttpUrl(value)) {
      return { success: false, error: "Enter a full http(s) link." };
    }
    valueText = value;
  } else if (value.length > field.maxLength) {
    return {
      success: false,
      error: `${field.label} must be ${field.maxLength} characters or fewer.`,
    };
  } else {
    valueText = value;
  }

  let observedAt = new Date();
  if (extras?.observedOn?.trim()) {
    const parsed = new Date(`${extras.observedOn.trim()}T12:00:00Z`);
    if (Number.isNaN(parsed.getTime())) {
      return { success: false, error: "Enter a valid observation date." };
    }
    observedAt = parsed;
  }

  const method = extras?.testingMethod?.trim() || "";
  const notes = method ? `Testing method: ${method}` : null;
  const source =
    access.relationship.relationshipType === "guardian" ? "guardian" : "athlete_self";

  try {
    await createObservation(
      db,
      {
        authorizedAthleteId: access.athleteId,
        audience: graphAudienceForRelationship(access.relationship.relationshipType),
        actorUserId: access.user.id,
        actorLabel: access.user.fullName || null,
      },
      {
        athleteId: access.athleteId,
        domain: field.domain,
        attributeDefinitionId: definition.id,
        valueType: catalogValueType(field),
        valueNumber,
        valueOrdinal,
        valueText,
        unit: field.unit ?? definition.unit ?? null,
        observedAt,
        source,
        recordedByUserId: access.user.id,
        visibility: definition.defaultVisibility,
        notes,
        metadata: method
          ? { testingMethod: method, provenance: "athlete_reported" }
          : { provenance: "athlete_reported" },
      },
    );
  } catch {
    return {
      success: false,
      error: "That measurement could not be saved. Nothing was recorded.",
    };
  }

  revalidatePath("/dashboard/athlete-graph");
  revalidatePath("/dashboard/intelligence");
  revalidatePath("/dashboard/passport");
  return { success: true };
}
