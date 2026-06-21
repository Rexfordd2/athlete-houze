import type { Metadata } from "next";
import { InvestorDeckViewer } from "@/components/investor/InvestorDeckViewer";

export const metadata: Metadata = {
  title: "Investor Deck | Athlete Houze",
  description: "Athlete Houze investor briefing deck.",
  robots: { index: false, follow: false },
};

export default function InvestorDeckPage() {
  return <InvestorDeckViewer />;
}
