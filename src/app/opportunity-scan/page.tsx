import type { Metadata } from "next";
import { FootballLeadMagnetPage } from "@/components/football/FootballLeadMagnetPage";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";

export const metadata: Metadata = {
  title: "Free Athlete Opportunity Scan · Athlete Houze",
  description:
    "A free 3–5 minute football recruiting scan that organizes what you already know into a clearer next step without promising an outcome.",
};

export const dynamic = "force-dynamic";

export default function AthleteOpportunityScanRoute() {
  return (
    <FootballLeadMagnetPage
      privateSavingEnabled={isPrivateOnboardingLegalAllowed()}
      experience="opportunity-scan"
    />
  );
}
