import type { Metadata } from "next";
import { InvestorDeckViewer } from "@/components/investor/InvestorDeckViewer";

export const metadata: Metadata = {
  title: "Investor Deck | Athlete Houze",
  description:
    "View the Athlete Houze investor deck. The AI Growth Staff for the Modern Athlete.",
  robots: { index: false, follow: false },
};

export default function InvestorDeckPage() {
  return <InvestorDeckViewer />;
}
