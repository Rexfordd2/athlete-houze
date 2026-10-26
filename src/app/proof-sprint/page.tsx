import type { Metadata } from "next";
import { ProofSprintPage } from "@/components/launch/ProofSprintPage";
import {
  resolveProofSprintCheckoutHref,
  tryBuildProofSprintComplimentaryHref,
  tryBuildProofSprintReservationHref,
} from "@/lib/launch";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Founding Athlete Proof Sprint · Athlete Houze",
  description:
    "A planned $150 in-person guided service. The free Athlete Houze app does not charge a card or start this sprint from a scan.",
};

export default function FoundingAthleteProofSprintRoute() {
  const checkoutHref = resolveProofSprintCheckoutHref();
  const contact = tryBuildProofSprintReservationHref();
  const complimentary = tryBuildProofSprintComplimentaryHref();
  const reservationHref = "href" in contact ? contact.href : null;
  const complimentaryHref = "href" in complimentary ? complimentary.href : null;

  return (
    <ProofSprintPage
      checkoutHref={checkoutHref}
      reservationHref={reservationHref}
      complimentaryHref={complimentaryHref}
    />
  );
}
