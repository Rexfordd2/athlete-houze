import type { Metadata } from "next";
import { FootballLeadMagnetPage } from "@/components/football/FootballLeadMagnetPage";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";

export const metadata: Metadata = {
  title: "Free Football Recruiting Game Plan | Athlete Houze",
  description:
    "Build a personalized football Best 25, explore every matching college program, identify proof gaps, and take the next three actions. Momentum, not magic.",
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
