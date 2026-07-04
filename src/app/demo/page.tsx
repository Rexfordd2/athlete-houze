import type { Metadata } from "next";
import { PublicDemoPage } from "@/components/pitch-deck/PublicDemoPage";

export const metadata: Metadata = {
  title: "Demo | Athlete Houze — AI Growth Staff",
  description:
    "Athlete Houze is the AI Growth Staff for the Modern Athlete. The athlete trains; Athlete Houze runs the growth engine.",
  robots: { index: false, follow: false },
};

export default function DemoPage() {
  return <PublicDemoPage />;
}
