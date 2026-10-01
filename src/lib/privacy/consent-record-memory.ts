import "server-only";

import { randomUUID } from "node:crypto";
import type { ConsentRecord, ConsentRecordInput } from "./types";
import { CONSENT_RECORD_VERSION } from "./types";
import { getCurrentLegalDocumentVersions } from "./legal-documents";

/**
 * In-isolate consent recording for Worker-safe claim paths.
 * Intentionally avoids filesystem APIs so Save Board claim does not pay
 * polyfill / cold-start cost on Cloudflare Workers.
 */
const memoryConsent: ConsentRecord[] = [];

export function recordConsentEventMemory(
  input: ConsentRecordInput,
): ConsentRecord {
  const current = getCurrentLegalDocumentVersions();
  const policyVersion = input.policyVersion?.trim() || current.privacyVersion;
  const termsVersion = input.termsVersion?.trim() || current.termsVersion;
  const createdAt = new Date().toISOString();

  const record: ConsentRecord = {
    id: randomUUID(),
    source: input.source,
    version: CONSENT_RECORD_VERSION,
    policyVersion,
    termsVersion,
    sessionId: input.sessionId?.trim() || null,
    athleteId: input.athleteId?.trim() || null,
    youthPath: Boolean(input.youthPath),
    guardianAcknowledged: Boolean(input.guardianAcknowledged),
    ageGate: input.ageGate ?? null,
    metadata: {
      ...(input.metadata ?? {}),
      privacyVersion: policyVersion,
      termsVersion,
      acknowledgedAt: createdAt,
      persistence: "memory_only",
    },
    createdAt,
  };

  memoryConsent.push(record);
  if (memoryConsent.length > 500) {
    memoryConsent.splice(0, memoryConsent.length - 400);
  }
  return record;
}

export function listMemoryConsentForTests(): ConsentRecord[] {
  return [...memoryConsent];
}

export function resetMemoryConsentForTests(): void {
  memoryConsent.length = 0;
}
