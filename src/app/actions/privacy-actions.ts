"use server";

import { z } from "zod";
import {
  createDataSubjectRequest,
  recordConsentEvent,
  type AgeGateValue,
  type DsarRequestType,
} from "@/lib/privacy/server";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { redactProductionError } from "@/lib/dev/mvp-guards";

const dsarSchema = z.object({
  requestType: z.enum(["delete", "export"]),
  contactEmail: z.string().email().max(320),
  athleteRef: z.string().max(200).optional(),
  sessionId: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
});

const consentSchema = z.object({
  source: z.enum([
    "football_save",
    "progressive_guardian",
    "privacy_page",
    "privacy_request",
  ]),
  sessionId: z.string().max(120).optional(),
  athleteId: z.string().uuid().optional(),
  youthPath: z.boolean().optional(),
  guardianAcknowledged: z.boolean().optional(),
  ageGate: z
    .enum(["thirteen_plus", "under_thirteen", "prefer_not"])
    .optional(),
});

export async function submitDataSubjectRequestAction(raw: unknown) {
  try {
    const limited = checkRateLimit("privacy:dsar", {
      limit: 8,
      windowMs: 60_000,
    });
    if (!limited.ok) {
      return {
        success: false as const,
        error: "Too many requests. Try again shortly.",
      };
    }

    const parsed = dsarSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        success: false as const,
        error: "Invalid request. Check email and request type.",
      };
    }

    const row = createDataSubjectRequest({
      requestType: parsed.data.requestType as DsarRequestType,
      contactEmail: parsed.data.contactEmail,
      athleteRef: parsed.data.athleteRef,
      sessionId: parsed.data.sessionId,
      notes: parsed.data.notes,
    });

    recordConsentEvent({
      source: "privacy_request",
      sessionId: parsed.data.sessionId,
      ageGate: undefined,
      metadata: { dsarRequestId: row.id, requestType: row.requestType },
    });

    return {
      success: true as const,
      requestId: row.id,
      message:
        "Request received for operator review. This does not automatically delete or export data.",
    };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not submit request"),
    };
  }
}

export async function recordPrivacyConsentAction(raw: unknown) {
  try {
    const limited = checkRateLimit("privacy:consent", {
      limit: 40,
      windowMs: 60_000,
    });
    if (!limited.ok) {
      return { success: false as const, error: "Too many requests." };
    }

    const parsed = consentSchema.safeParse(raw);
    if (!parsed.success) {
      return { success: false as const, error: "Invalid consent payload." };
    }

    const row = recordConsentEvent({
      source: parsed.data.source,
      sessionId: parsed.data.sessionId,
      athleteId: parsed.data.athleteId,
      youthPath: parsed.data.youthPath,
      guardianAcknowledged: parsed.data.guardianAcknowledged,
      ageGate: parsed.data.ageGate as AgeGateValue | undefined,
    });

    return { success: true as const, consentId: row.id };
  } catch (err) {
    return {
      success: false as const,
      error: redactProductionError(err, "Could not record consent"),
    };
  }
}
