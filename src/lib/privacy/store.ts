import "server-only";

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type {
  ConsentRecord,
  ConsentRecordInput,
  DsarRequest,
  DsarRequestInput,
} from "./types";
import { CONSENT_RECORD_VERSION, PRIVACY_POLICY_VERSION } from "./types";

const DATA_DIR = path.join(process.cwd(), ".data", "privacy");
const CONSENT_FILE = path.join(DATA_DIR, "consent-records.json");
const DSAR_FILE = path.join(DATA_DIR, "data-subject-requests.json");

function ensureDir(): void {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonArray<T>(file: string): T[] {
  try {
    if (!existsSync(file)) return [];
    const parsed = JSON.parse(readFileSync(file, "utf8")) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(file: string, rows: T[]): void {
  try {
    ensureDir();
    writeFileSync(file, JSON.stringify(rows, null, 2), "utf8");
  } catch {
    // Workers / read-only preview FS: in-memory only for this isolate.
  }
}

/** Scrub free-text notes before persistence (emails/phones already separate). */
export function scrubPrivacyNotes(notes: string | null | undefined): string | null {
  if (!notes) return null;
  let text = notes.slice(0, 2000);
  text = text.replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/gi, "[email]");
  text = text.replace(/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g, "[phone]");
  text = text.replace(/https?:\/\/\S+/gi, "[url]");
  return text.trim() || null;
}

export function recordConsentEvent(input: ConsentRecordInput): ConsentRecord {
  const record: ConsentRecord = {
    id: randomUUID(),
    source: input.source,
    version: CONSENT_RECORD_VERSION,
    policyVersion: input.policyVersion ?? PRIVACY_POLICY_VERSION,
    sessionId: input.sessionId?.trim() || null,
    athleteId: input.athleteId?.trim() || null,
    youthPath: Boolean(input.youthPath),
    guardianAcknowledged: Boolean(input.guardianAcknowledged),
    ageGate: input.ageGate ?? null,
    metadata: input.metadata ?? {},
    createdAt: new Date().toISOString(),
  };

  const rows = readJsonArray<ConsentRecord>(CONSENT_FILE);
  rows.unshift(record);
  writeJsonArray(CONSENT_FILE, rows.slice(0, 500));
  return record;
}

export function createDataSubjectRequest(
  input: DsarRequestInput,
): DsarRequest {
  const now = new Date().toISOString();
  const email = input.contactEmail.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("A valid contact email is required");
  }

  const row: DsarRequest = {
    id: randomUUID(),
    requestType: input.requestType,
    status: "received",
    contactEmail: email,
    athleteRef: input.athleteRef?.trim() || null,
    sessionId: input.sessionId?.trim() || null,
    notes: scrubPrivacyNotes(input.notes),
    metadata: {
      ...(input.metadata ?? {}),
      autoFulfill: false,
      notice:
        "Operator-reviewed queue only — no automatic deletion or export fulfillment.",
    },
    createdAt: now,
    updatedAt: now,
  };

  const rows = readJsonArray<DsarRequest>(DSAR_FILE);
  rows.unshift(row);
  writeJsonArray(DSAR_FILE, rows.slice(0, 500));
  return row;
}

export function listDataSubjectRequestsForTests(): DsarRequest[] {
  return readJsonArray<DsarRequest>(DSAR_FILE);
}

export function listConsentRecordsForTests(): ConsentRecord[] {
  return readJsonArray<ConsentRecord>(CONSENT_FILE);
}

export function resetPrivacyStoreForTests(): void {
  writeJsonArray(CONSENT_FILE, []);
  writeJsonArray(DSAR_FILE, []);
}
