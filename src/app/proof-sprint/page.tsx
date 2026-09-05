import type { Metadata } from "next";
import { ProofSprintPage } from "@/components/launch/ProofSprintPage";
import { resolveProofSprintCheckoutHref } from "@/lib/launch";
import { tryBuildFoundingPilotMailtoHref } from "@/lib/founding-athlete";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Founding Athlete Proof Sprint · Athlete Houze",
  description:
    "A $149 one-time guided beta delivering a private Athlete Graph, manually checked FitMap, 14-day action plan, proof checklist, parent summary, and review within 72 hours.",
};

export default function FoundingAthleteProofSprintRoute() {
  const checkoutHref = resolveProofSprintCheckoutHref();
  const contact = tryBuildFoundingPilotMailtoHref();
  const reservationHref = "href" in contact ? contact.href : null;

  return <ProofSprintPage checkoutHref={checkoutHref} reservationHref={reservationHref} />;
}

