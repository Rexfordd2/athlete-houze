import { getOwnershipStore } from "@/lib/auth";
import { requireAuthenticatedOperator } from "@/lib/auth/athlete-authorization";
import {
  computeProofSprintCommercialMetrics,
  receiptLedgerCsv,
} from "@/lib/launch-fulfillment/metrics";
import { listProofSprintCases } from "@/lib/launch-fulfillment/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const store = getOwnershipStore();
  try {
    await requireAuthenticatedOperator(store, {
      headerToken: request.headers.get("x-operator-token"),
    });
  } catch {
    return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  }
  const cases = await listProofSprintCases();
  const names = new Map(
    await Promise.all(
      cases.map(async (entry) => {
        const athlete = await store.findAthleteById(entry.athleteId);
        return [entry.athleteId, athlete?.displayName ?? "Athlete"] as const;
      }),
    ),
  );
  const metrics = computeProofSprintCommercialMetrics(
    cases.map((entry) => ({
      packageId: entry.packageId,
      athleteId: entry.athleteId,
      athleteLabel: names.get(entry.athleteId) ?? "Athlete",
      rowPaymentStatus: entry.paymentStatus,
      state: entry.state,
    })),
  );
  return new Response(receiptLedgerCsv(metrics.ledger), {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="proof-sprint-receipt-ledger.csv"',
      "cache-control": "no-store",
    },
  });
}
