/**
 * Permissioned records for one athlete's pasted links.
 *
 * Pure and synchronous. Persistence is a separate adapter. A save never
 * requests the URL, and the stored relationship is never a live sync.
 */

import { parsePortfolioUrl } from "./parse-url";
import {
  IMPORTED_FACT_VERIFICATION,
  IMPORTED_FACT_VERIFIED,
  assessImportedStatement,
  recheckFrom,
} from "./statements";
import type {
  AssignedRelationship,
  ImportedPortfolioFact,
  PortfolioActor,
  PortfolioConsent,
  PortfolioDenial,
  PortfolioLinkRecord,
  PortfolioLinkState,
  PortfolioMutation,
  PortfolioProvider,
} from "./types";

export interface PortfolioIdFactory {
  next: () => string;
}

const defaultIds: PortfolioIdFactory = {
  next: () => crypto.randomUUID(),
};

export function emptyPortfolioState(): PortfolioLinkState {
  return { consents: [], records: [] };
}

export function createIdFactory(prefix = "pl"): PortfolioIdFactory {
  let n = 0;
  return {
    next: () => {
      n += 1;
      return `${prefix}-${n}`;
    },
  };
}

function cloneState(state: PortfolioLinkState): PortfolioLinkState {
  return structuredClone(state);
}

function deny<T>(
  state: PortfolioLinkState,
  reason: PortfolioDenial,
  detail: string,
): PortfolioMutation<T> {
  return { ok: false, state, reason, detail };
}

function authorize(
  actor: PortfolioActor,
  athleteId: string,
): PortfolioDenial | null {
  if (actor.athleteId !== athleteId) return "permission_absent";
  if (!actor.authorizedAthleteIds.includes(athleteId)) return "permission_absent";
  if (actor.role !== "athlete" && actor.role !== "guardian") {
    return "permission_absent";
  }
  return null;
}

export function consentFor(
  state: PortfolioLinkState,
  athleteId: string,
): PortfolioConsent | null {
  return state.consents.find((row) => row.athleteId === athleteId) ?? null;
}

export function consentIsCurrent(consent: PortfolioConsent | null): boolean {
  if (!consent?.grantedAt || !consent.grantedByUserId || !consent.grantedByRole) {
    return false;
  }
  if (!consent.revokedAt) return true;
  return Date.parse(consent.grantedAt) > Date.parse(consent.revokedAt);
}

export function consentStanding(
  consent: PortfolioConsent | null,
): "missing" | "current" | "withdrawn" {
  if (consentIsCurrent(consent)) return "current";
  if (consent?.revokedAt) return "withdrawn";
  return "missing";
}

function activeRecords(
  state: PortfolioLinkState,
  athleteId: string,
): PortfolioLinkRecord[] {
  return state.records.filter(
    (record) => record.athleteId === athleteId && record.removedAt === null,
  );
}

function requireWriter(
  state: PortfolioLinkState,
  actor: PortfolioActor,
): PortfolioMutation<never> | null {
  const denied = authorize(actor, actor.athleteId);
  if (denied) return deny(state, denied, "this family only");
  return null;
}

export function grantPortfolioConsent(
  state: PortfolioLinkState,
  actor: PortfolioActor,
  now: Date,
): PortfolioMutation<PortfolioConsent> {
  const denied = requireWriter(state, actor);
  if (denied) return denied;
  if (actor.role !== "athlete" && actor.role !== "guardian") {
    return deny(state, "permission_absent", "this family only");
  }
  const next = cloneState(state);
  const consent: PortfolioConsent = {
    athleteId: actor.athleteId,
    grantedAt: now.toISOString(),
    grantedByUserId: actor.userId,
    grantedByRole: actor.role,
    revokedAt: null,
  };
  const index = next.consents.findIndex(
    (row) => row.athleteId === actor.athleteId,
  );
  if (index >= 0) next.consents[index] = consent;
  else next.consents.push(consent);
  return { ok: true, state: next, value: consent };
}

export function revokePortfolioConsent(
  state: PortfolioLinkState,
  actor: PortfolioActor,
  now: Date,
): PortfolioMutation<PortfolioConsent> {
  const denied = requireWriter(state, actor);
  if (denied) return denied;
  const next = cloneState(state);
  const existing = consentFor(next, actor.athleteId);
  const consent: PortfolioConsent = {
    athleteId: actor.athleteId,
    grantedAt: existing?.grantedAt ?? null,
    grantedByUserId: existing?.grantedByUserId ?? null,
    grantedByRole: existing?.grantedByRole ?? null,
    revokedAt: now.toISOString(),
  };
  const index = next.consents.findIndex(
    (row) => row.athleteId === actor.athleteId,
  );
  if (index >= 0) next.consents[index] = consent;
  else next.consents.push(consent);
  return { ok: true, state: next, value: consent };
}

function familyRole(
  actor: PortfolioActor,
): "athlete" | "guardian" | null {
  if (actor.role === "athlete" || actor.role === "guardian") return actor.role;
  return null;
}

function requireCurrentConsent(
  state: PortfolioLinkState,
  actor: PortfolioActor,
): PortfolioMutation<never> | null {
  const denied = requireWriter(state, actor);
  if (denied) return denied;
  const standing = consentStanding(consentFor(state, actor.athleteId));
  if (standing === "withdrawn") {
    return deny(state, "consent_withdrawn", "consent was withdrawn");
  }
  if (standing !== "current") {
    return deny(state, "consent_required", "consent is not on file");
  }
  return null;
}

export function savePortfolioLink(
  state: PortfolioLinkState,
  input: {
    actor: PortfolioActor;
    rawUrl: string;
    now: Date;
    ids?: PortfolioIdFactory;
  },
): PortfolioMutation<PortfolioLinkRecord> {
  const denied = requireCurrentConsent(state, input.actor);
  if (denied) return denied;
  const parsed = parsePortfolioUrl(input.rawUrl);
  if (!parsed.ok) {
    return deny(
      state,
      "malicious_url",
      `${parsed.reason}: ${parsed.detail}`,
    );
  }
  const active = activeRecords(state, input.actor.athleteId);
  if (active.some((record) => record.canonicalUrl === parsed.link.canonicalUrl)) {
    return deny(state, "duplicate_record", "this URL is already saved");
  }
  if (active.some((record) => record.provider === parsed.link.provider)) {
    return deny(
      state,
      "duplicate_record",
      parsed.link.provider === "hudl"
        ? "one Hudl film link is already saved; replace that link"
        : "one SportsRecruits profile is already saved; replace that link",
    );
  }
  const role = familyRole(input.actor);
  if (!role) return deny(state, "permission_absent", "this family only");
  const expiresAt = recheckFrom(input.now);
  const record: PortfolioLinkRecord = {
    id: (input.ids ?? defaultIds).next(),
    athleteId: input.actor.athleteId,
    provider: parsed.link.provider,
    relationship: "external_link_only",
    canonicalUrl: parsed.link.canonicalUrl,
    embedUrl: parsed.link.embedUrl,
    capturedAt: input.now.toISOString(),
    suppliedByUserId: input.actor.userId,
    suppliedByRole: role,
    recheckBy: expiresAt,
    expiresAt,
    brokenAt: null,
    removedAt: null,
    importFact: null,
  };
  const next = cloneState(state);
  next.records.push(record);
  return { ok: true, state: next, value: record };
}

export function replacePortfolioLink(
  state: PortfolioLinkState,
  input: {
    actor: PortfolioActor;
    recordId: string;
    rawUrl: string;
    now: Date;
  },
): PortfolioMutation<PortfolioLinkRecord> {
  const denied = requireCurrentConsent(state, input.actor);
  if (denied) return denied;
  const current = state.records.find(
    (record) =>
      record.id === input.recordId &&
      record.athleteId === input.actor.athleteId &&
      record.removedAt === null,
  );
  if (!current) return deny(state, "not_found", "link is not on file");
  const parsed = parsePortfolioUrl(input.rawUrl);
  if (!parsed.ok) {
    return deny(state, "malicious_url", `${parsed.reason}: ${parsed.detail}`);
  }
  if (parsed.link.provider !== current.provider) {
    return deny(
      state,
      "malicious_url",
      "path_not_permitted: replace a film link with a film link",
    );
  }
  const duplicate = activeRecords(state, input.actor.athleteId).some(
    (record) =>
      record.id !== current.id &&
      record.canonicalUrl === parsed.link.canonicalUrl,
  );
  if (duplicate) {
    return deny(state, "duplicate_record", "this URL is already saved");
  }
  const role = familyRole(input.actor);
  if (!role) return deny(state, "permission_absent", "this family only");
  const expiresAt = recheckFrom(input.now);
  const urlChanged = parsed.link.canonicalUrl !== current.canonicalUrl;
  const replacement: PortfolioLinkRecord = {
    ...current,
    canonicalUrl: parsed.link.canonicalUrl,
    embedUrl: parsed.link.embedUrl,
    capturedAt: input.now.toISOString(),
    suppliedByUserId: input.actor.userId,
    suppliedByRole: role,
    recheckBy: expiresAt,
    expiresAt,
    brokenAt: null,
    relationship: urlChanged
      ? "external_link_only"
      : current.relationship,
    importFact: urlChanged ? null : current.importFact,
  };
  const next = cloneState(state);
  next.records = next.records.map((record) =>
    record.id === current.id ? replacement : record,
  );
  return { ok: true, state: next, value: replacement };
}

export function removePortfolioLink(
  state: PortfolioLinkState,
  input: { actor: PortfolioActor; recordId: string; now: Date },
): PortfolioMutation<PortfolioLinkRecord> {
  const denied = requireWriter(state, input.actor);
  if (denied) return denied;
  const current = state.records.find(
    (record) =>
      record.id === input.recordId &&
      record.athleteId === input.actor.athleteId &&
      record.removedAt === null,
  );
  if (!current) return deny(state, "not_found", "link is not on file");
  const removed: PortfolioLinkRecord = {
    ...current,
    removedAt: input.now.toISOString(),
  };
  const next = cloneState(state);
  next.records = next.records.map((record) =>
    record.id === current.id ? removed : record,
  );
  return { ok: true, state: next, value: removed };
}

export function markPortfolioLinkBroken(
  state: PortfolioLinkState,
  input: { actor: PortfolioActor; recordId: string; now: Date },
): PortfolioMutation<PortfolioLinkRecord> {
  const denied = requireWriter(state, input.actor);
  if (denied) return denied;
  const current = state.records.find(
    (record) =>
      record.id === input.recordId &&
      record.athleteId === input.actor.athleteId &&
      record.removedAt === null,
  );
  if (!current) return deny(state, "not_found", "link is not on file");
  const broken: PortfolioLinkRecord = {
    ...current,
    brokenAt: input.now.toISOString(),
  };
  const next = cloneState(state);
  next.records = next.records.map((record) =>
    record.id === current.id ? broken : record,
  );
  return { ok: true, state: next, value: broken };
}

export function importPortfolioFact(
  state: PortfolioLinkState,
  input: {
    actor: PortfolioActor;
    recordId: string;
    statement: string;
    now: Date;
  },
): PortfolioMutation<PortfolioLinkRecord> {
  const denied = requireCurrentConsent(state, input.actor);
  if (denied) return denied;
  const current = state.records.find(
    (record) =>
      record.id === input.recordId &&
      record.athleteId === input.actor.athleteId &&
      record.removedAt === null,
  );
  if (!current) return deny(state, "not_found", "link is not on file");
  const role = familyRole(input.actor);
  if (!role) return deny(state, "permission_absent", "this family only");
  const assessed = assessImportedStatement(input.statement);
  if (!assessed.ok) return deny(state, assessed.reason, assessed.detail);
  const expiresAt = recheckFrom(input.now);
  const fact: ImportedPortfolioFact = {
    statement: assessed.statement,
    capturedAt: input.now.toISOString(),
    suppliedByUserId: input.actor.userId,
    suppliedByRole: role,
    verified: IMPORTED_FACT_VERIFIED,
    verifiedExplanation: IMPORTED_FACT_VERIFICATION,
    recheckBy: expiresAt,
    expiresAt,
  };
  const relationship: AssignedRelationship =
    "athlete_authorized_imported_evidence";
  const updated: PortfolioLinkRecord = {
    ...current,
    relationship,
    importFact: fact,
    recheckBy: expiresAt,
    expiresAt,
  };
  const next = cloneState(state);
  next.records = next.records.map((record) =>
    record.id === current.id ? updated : record,
  );
  return { ok: true, state: next, value: updated };
}

export function activeProviderCount(
  state: PortfolioLinkState,
  athleteId: string,
  provider: PortfolioProvider,
): number {
  return activeRecords(state, athleteId).filter(
    (record) => record.provider === provider,
  ).length;
}
