import type { Metadata } from "next";
import { db } from "@/db/client";
import { InvestorPackagePage } from "@/components/pitch-deck/InvestorPackagePage";
import { getInvestorProofSummary } from "@/lib/pitch-deck";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Investor Package | Athlete Houze",
  description:
    "Deck-aligned investor package: AI Growth Staff, Growth Sprint wedge, Athlete Graph moat, and evidenced proof only.",
  robots: { index: false, follow: false },
};

export default async function InvestorPackageRoute() {
  const summary = await getInvestorProofSummary({ db });
  return <InvestorPackagePage summary={summary} />;
}
