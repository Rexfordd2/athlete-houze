"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import {
  athleteGraphAttributeDefinitions,
  type AthleteGraphDomain,
} from "@/db/schema/athlete-graph";
import { createObservation } from "@/lib/athlete-graph/progressive-repository";
import { graphAudienceForRelationship } from "@/lib/athlete-graph/graph-tabs";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { canWriteAthleteResource } from "@/lib/auth/athlete-authorization";
import { DEMO_ATHLETE_ID } from "@/lib/constants";

/**
 * Progressive profile fields used to live only in this browser's localStorage,
 * so they were lost on a new device and never carried provenance. These are the
 * seeded attribute definitions they map onto in the canonical graph.
 */
export const GRAPH_SELF_REPORTED_FIELDS = [
  {
    id: "height_in",
    label: "Height",
    domain: "physical_capacity" as AthleteGraphDomain,
    attributeKey: "height_in",
    kind: "number" as const,
    unit: "in",
    min: 48,
    max: 90,
  },
  {
    id: "weight_lb",
    label: "Weight",
    domain: "physical_capacity" as AthleteGraphDomain,
    attributeKey: "weight_lb",
    kind: "number" as const,
    unit: "lb",
    min: 80,
    max: 420,
  },
  {
    id: "gpa_band",
    label: "GPA band",
    domain: "academic_life_stability" as AthleteGraphDomain,
    attributeKey: "gpa_band",
    kind: "ordinal" as const,
    unit: null,
    options: ["below_2.5", "2.5_2.9", "3.0_3.4", "3.5_plus"],
  },
] as const;

export type GraphSelfReportedFieldId =
  (typeof GRAPH_SELF_REPORTED_FIELDS)[number]["id"];

export type SaveGraphMeasurementResult =
  | { success: true }
  | { success: false; error: string };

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
): Promise<SaveGraphMeasurementResult> {
  const field = GRAPH_SELF_REPORTED_FIELDS.find((item) => item.id === fieldId);
  if (!field) {
    return { success: false, error: "That field is not editable here." };
  }

  const access = await requirePageAthleteAccess({ resource: "progressive_profile" });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    return { success: false, error: "Not available on this account." };
  }
  if (!canWriteAthleteResource(access.relationship, "progressive_profile")) {
    return {
      success: false,
      error: "Your access to this athlete does not allow editing their profile.",
    };
  }

  const [definition] = await db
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

  if (field.kind === "number") {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < field.min || parsed > field.max) {
      return {
        success: false,
        error: `Enter a ${field.label.toLowerCase()} between ${field.min} and ${field.max} ${field.unit}.`,
      };
    }
    valueNumber = parsed;
  } else {
    const index = field.options.indexOf(value as (typeof field.options)[number]);
    if (index < 0) {
      return { success: false, error: "Choose one of the listed options." };
    }
    valueOrdinal = index;
  }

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
        valueType: definition.valueType,
        valueNumber,
        valueOrdinal,
        unit: field.unit ?? definition.unit ?? null,
        observedAt: new Date(),
        source,
        recordedByUserId: access.user.id,
        visibility: definition.defaultVisibility,
      },
    );
  } catch {
    return {
      success: false,
      error: "That measurement could not be saved. Nothing was recorded.",
    };
  }

  revalidatePath("/dashboard/athlete-graph");
  return { success: true };
}
