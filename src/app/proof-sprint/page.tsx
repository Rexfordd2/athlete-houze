import type { Metadata } from "next";
import { ProofSprintPage } from "@/components/launch/ProofSprintPage";
import {
  tryBuildProofSprintComplimentaryHref,
  tryBuildProofSprintReservationHref,
} from "@/lib/launch";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Founding Athlete Proof Sprint · Athlete Houze",
  description:
    "A $150 one-time in-person guided beta delivering a private Athlete Graph, manually checked FitMap, 14-day action plan, proof checklist, parent summary, and review within 72 hours.",
};

export default function FoundingAthleteProofSprintRoute() {
  const contact = tryBuildProofSprintReservationHref();
  const complimentary = tryBuildProofSprintComplimentaryHref();
  const reservationHref = "href" in contact ? contact.href : null;
  const complimentaryHref = "href" in complimentary ? complimentary.href : null;

  return (
    <ProofSprintPage
      reservationHref={reservationHref}
      complimentaryHref={complimentaryHref}
    />
  );
}
