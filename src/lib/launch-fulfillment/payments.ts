/**
 * Offline payment ledger for a commercial Proof Sprint case.
 *
 * Athlete Houze never charges a card. The founder collects payment in person
 * (cash or an external card-present terminal) and an authorized operator
 * records what was collected. Entries are append-only: a correction adds a
 * void entry that points at the wrong one, and a refund adds a refund entry,
 * so the original history is never rewritten.
 */

export const OFFLINE_PAYMENT_METHODS = [
  "cash",
  "card_present_external",
  "check",
  "other_in_person",
] as const;

export type OfflinePaymentMethod = (typeof OFFLINE_PAYMENT_METHODS)[number];

export const OFFLINE_PAYMENT_METHOD_LABEL: Record<OfflinePaymentMethod, string> = {
  cash: "Cash",
  card_present_external: "Card in person (external terminal)",
  check: "Check",
  other_in_person: "Other in-person method",
};

export type LedgerEntryKind = "payment" | "refund" | "void";

export interface OfflineLedgerEntry {
  id: string;
  kind: LedgerEntryKind;
  amountCents: number;
  /** Date the money changed hands, YYYY-MM-DD. Null on a void. */
  collectedOn: string | null;
  method: OfflinePaymentMethod | null;
  /** External receipt or reference number from the founder's own ledger. */
  reference: string | null;
  note: string | null;
  voidsEntryId: string | null;
  recordedAt: string;
  recordedBy: string;
}

export type CasePaymentStatus =
  | "not_collected"
  | "deposit_recorded"
  | "paid_offline"
  | "comped"
  | "refunded";

export interface LedgerSummary {
  collectedCents: number;
  refundedCents: number;
  netCents: number;
  balanceDueCents: number;
  status: CasePaymentStatus;
  /** When the recorded payments first covered the price. */
  fullyPaidAt: string | null;
  activeEntries: OfflineLedgerEntry[];
  voidedEntryIds: string[];
}

const MAX_AMOUNT_CENTS = 1_000_000;
const EARLIEST_COLLECTION_DATE = "2026-01-01";
const LONG_DIGIT_RUN = /(?:\d[ -]?){13,}/;
const NOTE_DIGIT_RUN = /(?:\d[ -]?){9,}/;
const SENSITIVE_FINANCIAL = /\b(cvv|cvc|security code|routing|account (?:number|no)|iban|swift|pin)\b/i;
const REFERENCE_SHAPE = /^[A-Za-z0-9][A-Za-z0-9 #._/-]{2,39}$/;

export function isOfflinePaymentMethod(value: string): value is OfflinePaymentMethod {
  return (OFFLINE_PAYMENT_METHODS as readonly string[]).includes(value);
}

export function normalizeReference(value: string): string {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

export function normalizeLedger(raw: unknown): OfflineLedgerEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: OfflineLedgerEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Partial<OfflineLedgerEntry>;
    if (typeof entry.id !== "string" || !entry.id) continue;
    if (entry.kind !== "payment" && entry.kind !== "refund" && entry.kind !== "void") continue;
    if (typeof entry.recordedAt !== "string" || typeof entry.recordedBy !== "string") continue;
    const amount = Number(entry.amountCents);
    entries.push({
      id: entry.id,
      kind: entry.kind,
      amountCents: Number.isInteger(amount) && amount >= 0 ? amount : 0,
      collectedOn: typeof entry.collectedOn === "string" ? entry.collectedOn : null,
      method:
        typeof entry.method === "string" && isOfflinePaymentMethod(entry.method)
          ? entry.method
          : null,
      reference: typeof entry.reference === "string" ? entry.reference : null,
      note: typeof entry.note === "string" ? entry.note : null,
      voidsEntryId: typeof entry.voidsEntryId === "string" ? entry.voidsEntryId : null,
      recordedAt: entry.recordedAt,
      recordedBy: entry.recordedBy,
    });
  }
  return entries;
}

export function summarizeLedger(input: {
  ledger: readonly OfflineLedgerEntry[];
  priceCents: number;
  complimentary: boolean;
}): LedgerSummary {
  const voided = new Set(
    input.ledger
      .filter((entry) => entry.kind === "void" && entry.voidsEntryId)
      .map((entry) => entry.voidsEntryId as string),
  );
  const active = input.ledger.filter(
    (entry) => entry.kind !== "void" && !voided.has(entry.id),
  );
  const payments = active
    .filter((entry) => entry.kind === "payment")
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  const collectedCents = payments.reduce((sum, entry) => sum + entry.amountCents, 0);
  const refundedCents = active
    .filter((entry) => entry.kind === "refund")
    .reduce((sum, entry) => sum + entry.amountCents, 0);
  const netCents = collectedCents - refundedCents;

  let fullyPaidAt: string | null = null;
  if (input.priceCents > 0) {
    let running = 0;
    for (const entry of payments) {
      running += entry.amountCents;
      if (running >= input.priceCents) {
        fullyPaidAt = entry.recordedAt;
        break;
      }
    }
  }

  let status: CasePaymentStatus;
  if (input.complimentary) status = "comped";
  else if (refundedCents > 0) status = "refunded";
  else if (input.priceCents > 0 && netCents >= input.priceCents) status = "paid_offline";
  else if (netCents > 0) status = "deposit_recorded";
  else status = "not_collected";

  return {
    collectedCents,
    refundedCents,
    netCents,
    balanceDueCents: input.complimentary ? 0 : Math.max(0, input.priceCents - netCents),
    status,
    fullyPaidAt: status === "paid_offline" ? fullyPaidAt : null,
    activeEntries: active,
    voidedEntryIds: [...voided],
  };
}

function dateRefusal(collectedOn: string, now: Date): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(collectedOn)) return "Enter the date the money was collected.";
  const date = new Date(`${collectedOn}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime())) return "Enter the date the money was collected.";
  if (collectedOn < EARLIEST_COLLECTION_DATE) return "That collection date is too early for this offer.";
  const latest = new Date(now);
  latest.setUTCDate(latest.getUTCDate() + 1);
  if (date.getTime() > latest.getTime()) return "The collection date cannot be in the future.";
  return null;
}

function textRefusal(value: string | null | undefined): string | null {
  if (!value) return null;
  if (NOTE_DIGIT_RUN.test(value) || SENSITIVE_FINANCIAL.test(value)) {
    return "Remove card, bank, or account numbers. Record only the receipt reference.";
  }
  return null;
}

export interface PaymentDraft {
  amountCents: number;
  collectedOn: string;
  method: string;
  reference: string;
  note?: string | null;
}

/** References already used by other active entries, normalized. */
export type UsedReferences = ReadonlySet<string>;

export function paymentRefusal(input: {
  draft: PaymentDraft;
  summary: LedgerSummary;
  priceCents: number;
  complimentary: boolean;
  usedReferences: UsedReferences;
  now?: Date;
}): string | null {
  const now = input.now ?? new Date();
  const { draft } = input;
  if (input.complimentary) {
    return "This is a complimentary case. Payment cannot be recorded on it.";
  }
  if (input.summary.status === "refunded") {
    return "This case has a recorded refund. Do not record new payment on it.";
  }
  if (!Number.isInteger(draft.amountCents) || draft.amountCents <= 0 || draft.amountCents > MAX_AMOUNT_CENTS) {
    return "Enter the amount collected in dollars and cents.";
  }
  if (draft.amountCents > input.summary.balanceDueCents) {
    return `That is more than the balance due ($${(input.summary.balanceDueCents / 100).toFixed(2)}). Record only what was collected for this case.`;
  }
  const dateError = dateRefusal(draft.collectedOn, now);
  if (dateError) return dateError;
  if (!isOfflinePaymentMethod(draft.method)) return "Choose how the payment was collected.";
  const reference = draft.reference.trim();
  if (!REFERENCE_SHAPE.test(reference)) {
    return "Enter the external receipt or reference number (3 to 40 letters, numbers, or # . _ / -).";
  }
  if (LONG_DIGIT_RUN.test(reference)) {
    return "That looks like a card number. Record only the receipt reference.";
  }
  if (input.usedReferences.has(normalizeReference(reference))) {
    return "That receipt reference is already recorded. The same collection cannot be counted twice.";
  }
  return textRefusal(draft.note ?? null);
}

export function refundRefusal(input: {
  draft: PaymentDraft;
  summary: LedgerSummary;
  complimentary: boolean;
  usedReferences: UsedReferences;
  now?: Date;
}): string | null {
  const now = input.now ?? new Date();
  const { draft } = input;
  if (input.complimentary) return "A complimentary case has no payment to refund.";
  if (input.summary.netCents <= 0) return "There is no recorded collection to refund.";
  if (!Number.isInteger(draft.amountCents) || draft.amountCents <= 0) {
    return "Enter the refunded amount in dollars and cents.";
  }
  if (draft.amountCents > input.summary.netCents) {
    return "A refund cannot exceed the net amount collected.";
  }
  const dateError = dateRefusal(draft.collectedOn, now);
  if (dateError) return dateError.replace("collected", "refunded");
  if (!isOfflinePaymentMethod(draft.method)) return "Choose how the refund was returned.";
  const reference = draft.reference.trim();
  if (!REFERENCE_SHAPE.test(reference) || LONG_DIGIT_RUN.test(reference)) {
    return "Enter the external refund reference (3 to 40 letters, numbers, or # . _ / -).";
  }
  if (input.usedReferences.has(normalizeReference(reference))) {
    return "That refund reference is already recorded.";
  }
  const note = draft.note?.trim() ?? "";
  if (note.length < 10) return "Say why the refund was given (at least 10 characters).";
  return textRefusal(note);
}

export function voidRefusal(input: {
  ledger: readonly OfflineLedgerEntry[];
  summary: LedgerSummary;
  entryId: string;
  reason: string;
}): string | null {
  const target = input.ledger.find((entry) => entry.id === input.entryId);
  if (!target || target.kind === "void") return "Choose a recorded payment or refund to correct.";
  if (input.summary.voidedEntryIds.includes(target.id)) return "That entry is already corrected.";
  if (target.kind === "payment" && input.summary.netCents - target.amountCents < 0) {
    return "Correct the refund first. Voiding this payment would leave more refunded than collected.";
  }
  const reason = input.reason.trim();
  if (reason.length < 10) return "Explain the correction (at least 10 characters).";
  return textRefusal(reason);
}

export function buildPaymentEntry(input: {
  id: string;
  kind: "payment" | "refund";
  draft: PaymentDraft;
  recordedBy: string;
  recordedAt?: Date;
}): OfflineLedgerEntry {
  return {
    id: input.id,
    kind: input.kind,
    amountCents: input.draft.amountCents,
    collectedOn: input.draft.collectedOn,
    method: input.draft.method as OfflinePaymentMethod,
    reference: normalizeReference(input.draft.reference),
    note: input.draft.note?.trim() ? input.draft.note.trim() : null,
    voidsEntryId: null,
    recordedAt: (input.recordedAt ?? new Date()).toISOString(),
    recordedBy: input.recordedBy,
  };
}

export function buildVoidEntry(input: {
  id: string;
  entryId: string;
  reason: string;
  recordedBy: string;
  recordedAt?: Date;
}): OfflineLedgerEntry {
  return {
    id: input.id,
    kind: "void",
    amountCents: 0,
    collectedOn: null,
    method: null,
    reference: null,
    note: input.reason.trim(),
    voidsEntryId: input.entryId,
    recordedAt: (input.recordedAt ?? new Date()).toISOString(),
    recordedBy: input.recordedBy,
  };
}

/** Parse "150", "150.00", or "$75.50" into integer cents. */
export function parseDollarsToCents(value: string): number | null {
  const cleaned = value.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
