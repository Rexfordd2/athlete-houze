import type { Metadata } from "next";
import { AthleteHouzeEcosystemPage } from "@/components/athlete-houze/AthleteHouzeEcosystemPage";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Ecosystem Vision Map | Athlete Houze",
  description: "Future-state ecosystem mockup for Athlete Houze",
  robots: { index: false, follow: false },
};

export default function EcosystemDemoPage() {
  return <AthleteHouzeEcosystemPage />;
}
