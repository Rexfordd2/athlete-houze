import type { Metadata } from "next";
import { EcosystemDemoPageContent } from "@/components/ecosystem/EcosystemDemoPageContent";

export const metadata: Metadata = {
  title: "Athlete Houze Ecosystem Demo",
  description: "Future-state ecosystem mockup for Athlete Houze",
  robots: { index: false, follow: false },
};

export default function EcosystemDemoPage() {
  return <EcosystemDemoPageContent />;
}
