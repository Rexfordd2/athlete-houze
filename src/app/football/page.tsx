import type { Metadata } from "next";
import { FootballLeadMagnetPage } from "@/components/football/FootballLeadMagnetPage";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";

export const metadata: Metadata = {
  title: "Free Football Recruiting Game Plan | Athlete Houze",
  description:
    "Build your free football recruiting game plan — stage diagnosis, limited real-school preview, proof gaps, and three immediate actions. Momentum, not magic.",
  alternates: {
    canonical: "/football",
  },
};

export const dynamic = "force-dynamic";

export default function FootballPage() {
  return (
    <FootballLeadMagnetPage
      privateSavingEnabled={isPrivateOnboardingLegalAllowed()}
    />
  );
}
