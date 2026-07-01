import type { Metadata } from "next";
import { InvestorDeckViewer } from "@/components/investor/InvestorDeckViewer";

export const metadata: Metadata = {
  title: "Investor Deck | Athlete Houze",
  description:
    "View the Athlete Houze investor deck. One connected platform for the future of sports.",
  robots: { index: false, follow: false },
};

export default function InvestorDeckPage() {
  return <InvestorDeckViewer />;
}
