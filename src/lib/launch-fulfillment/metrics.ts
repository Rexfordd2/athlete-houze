import {
  casePaymentSummary,
  isCommercialCase,
  requiredDeliverablesApproved,
  type ProofSprintCaseState,
} from "./lifecycle";
import {
  OFFLINE_PAYMENT_METHOD_LABEL,
  type CasePaymentStatus,
  type LedgerEntryKind,
} from "./payments";

export interface MetricsCaseInput {
  packageId: string;
  athleteId: string;
  athleteLabel: string;
  /** Status stored on the package row. Used only to flag rows with no ledger. */
  rowPaymentStatus: string;
  state: ProofSprintCaseState;
}

export interface ReceiptLedgerRow {
  entryId: string;
  packageId: string;
  athleteLabel: string;
  kind: LedgerEntryKind;
  amountCents: number;
  collectedOn: string | null;
  methodLabel: string | null;
  reference: string | null;
  note: string | null;
  voidsEntryId: string | null;
  voided: boolean;
  recordedAt: string;
  recordedBy: string;
  /** True when this collection was already counted under the same reference. */
  duplicateOf: string | null;
}

export interface ProofSprintCommercialMetrics {
  commercialCases: number;
  complimentaryCases: number;
  paidAthletes: number;
  depositOnlyAthletes: number;
  notCollectedCases: number;
  refundedAthletes: number;
  /** Customers with any recorded collection, the refund-rate denominator. */
  collectingCustomers: number;
  refundRate: number | null;
  grossCollectedCents: number;
  refundedCents: number;
  netRevenueCents: number;
  activeDeliveries: number;
  deliveredOnTime: number;
  deliveredLate: number;
  overdueOpen: number;
  missingDeliverableCases: number;
  onTimeRate: number | null;
  /** Rows whose stored status says money changed hands but the ledger has no entry. */
  unverifiedLegacyRows: number;
  ledger: ReceiptLedgerRow[];
}

function dedupeKey(kind: LedgerEntryKind, reference: string | null): string | null {
  return reference ? `${kind}:${reference}` : null;
}

export function computeProofSprintCommercialMetrics(
  cases: readonly MetricsCaseInput[],
  now = new Date(),
): ProofSprintCommercialMetrics {
  const byAthlete = new Map<string, CasePaymentStatus>();
  const collecting = new Set<string>();
  const seenReferences = new Map<string, string>();
  const ledger: ReceiptLedgerRow[] = [];
  let commercialCases = 0;
  let complimentaryCases = 0;
  let notCollectedCases = 0;
  let grossCollectedCents = 0;
  let refundedCents = 0;
  let activeDeliveries = 0;
  let deliveredOnTime = 0;
  let deliveredLate = 0;
  let overdueOpen = 0;
  let missingDeliverableCases = 0;
  let unverifiedLegacyRows = 0;

  const ordered = [...cases].sort((a, b) => a.packageId.localeCompare(b.packageId));
  for (const entry of ordered) {
    const { state } = entry;
    const commercial = isCommercialCase(state);
    if (commercial) commercialCases += 1;
    else complimentaryCases += 1;

    const summary = casePaymentSummary(state);
    const voided = new Set(summary.voidedEntryIds);
    const entries = [...state.payments].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
    for (const item of entries) {
      const active = item.kind !== "void" && !voided.has(item.id);
      const key = active ? dedupeKey(item.kind, item.reference) : null;
      const duplicateOf = key ? (seenReferences.get(key) ?? null) : null;
      if (key && !duplicateOf) seenReferences.set(key, item.id);
      ledger.push({
        entryId: item.id,
        packageId: entry.packageId,
        athleteLabel: entry.athleteLabel,
        kind: item.kind,
        amountCents: item.amountCents,
        collectedOn: item.collectedOn,
        methodLabel: item.method ? OFFLINE_PAYMENT_METHOD_LABEL[item.method] : null,
        reference: item.reference,
        note: item.note,
        voidsEntryId: item.voidsEntryId,
        voided: voided.has(item.id),
        recordedAt: item.recordedAt,
        recordedBy: item.recordedBy,
        duplicateOf,
      });
      if (!active || duplicateOf || !commercial) continue;
      if (item.kind === "payment") grossCollectedCents += item.amountCents;
      if (item.kind === "refund") refundedCents += item.amountCents;
    }

    if (commercial) {
      if (summary.collectedCents > 0) collecting.add(entry.athleteId);
      if (summary.status === "not_collected") notCollectedCases += 1;
      const previous = byAthlete.get(entry.athleteId);
      if (previous !== "paid_offline" && previous !== "refunded") {
        byAthlete.set(entry.athleteId, summary.status);
      }
    }
    if (
      state.payments.length === 0 &&
      ["paid_offline", "deposit_recorded", "refunded"].includes(entry.rowPaymentStatus)
    ) {
      unverifiedLegacyRows += 1;
    }

    if (summary.status === "refunded" && !state.deliveredAt) continue;
    if (!state.clockStartedAt || !state.dueAt) continue;
    const due = new Date(state.dueAt).getTime();
    if (state.deliveredAt) {
      if (new Date(state.deliveredAt).getTime() <= due) deliveredOnTime += 1;
      else deliveredLate += 1;
      continue;
    }
    activeDeliveries += 1;
    if (now.getTime() > due) overdueOpen += 1;
    if (!requiredDeliverablesApproved(state)) missingDeliverableCases += 1;
  }

  const statuses = [...byAthlete.values()];
  const paidAthletes = statuses.filter((status) => status === "paid_offline").length;
  const refundedAthletes = statuses.filter((status) => status === "refunded").length;
  const depositOnlyAthletes = statuses.filter((status) => status === "deposit_recorded").length;
  const measured = deliveredOnTime + deliveredLate + overdueOpen;

  return {
    commercialCases,
    complimentaryCases,
    paidAthletes,
    depositOnlyAthletes,
    notCollectedCases,
    refundedAthletes,
    collectingCustomers: collecting.size,
    refundRate: collecting.size > 0 ? refundedAthletes / collecting.size : null,
    grossCollectedCents,
    refundedCents,
    netRevenueCents: grossCollectedCents - refundedCents,
    activeDeliveries,
    deliveredOnTime,
    deliveredLate,
    overdueOpen,
    missingDeliverableCases,
    onTimeRate: measured > 0 ? deliveredOnTime / measured : null,
    unverifiedLegacyRows,
    ledger,
  };
}

const CSV_COLUMNS = [
  "entry_id",
  "case_id",
  "athlete",
  "kind",
  "amount_usd",
  "collected_on",
  "method",
  "reference",
  "voided",
  "voids_entry",
  "duplicate_of",
  "recorded_at",
  "note",
] as const;

function csvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV for reconciling against the founder's external receipt book. */
export function receiptLedgerCsv(rows: readonly ReceiptLedgerRow[]): string {
  const lines = [CSV_COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.entryId,
        row.packageId,
        row.athleteLabel,
        row.kind,
        (row.amountCents / 100).toFixed(2),
        row.collectedOn ?? "",
        row.methodLabel ?? "",
        row.reference ?? "",
        row.voided ? "yes" : "no",
        row.voidsEntryId ?? "",
        row.duplicateOf ?? "",
        row.recordedAt,
        row.note ?? "",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\n");
}
