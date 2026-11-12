import { GET as receiptLedgerCsv } from "@/app/api/operator/proof-sprint-ledger/route";

export const dynamic = "force-dynamic";

/** The operator unlock cookie is scoped to /dashboard, so the board's download lives here. */
export function GET(request: Request) {
  return receiptLedgerCsv(request);
}
