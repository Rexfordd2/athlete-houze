import type { AthleteGraphDomain } from "@/db/schema/athlete-graph";

/**
 * Self-reportable graph fields and the seeded attribute definitions they map
 * onto.
 *
 * This is data, not an action. It previously lived in
 * `src/app/actions/save-graph-measurement.ts`, a module marked `"use server"`,
 * where Next.js requires every export to be an async function — and a client
 * component imported the constant from there to build its form. Keeping the
 * definitions here lets both the client form and the server action read the
 * same list without a client bundle reaching into a server-action module.
 *
 * @see https://nextjs.org/docs/messages/invalid-use-server-value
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

export type GraphSelfReportedField = (typeof GRAPH_SELF_REPORTED_FIELDS)[number];

export type GraphSelfReportedFieldId = GraphSelfReportedField["id"];

export const GPA_BAND_LABELS: Record<string, string> = {
  "below_2.5": "Below 2.5",
  "2.5_2.9": "2.5 – 2.9",
  "3.0_3.4": "3.0 – 3.4",
  "3.5_plus": "3.5 or higher",
};

export function findGraphSelfReportedField(
  fieldId: string,
): GraphSelfReportedField | undefined {
  return GRAPH_SELF_REPORTED_FIELDS.find((field) => field.id === fieldId);
}
