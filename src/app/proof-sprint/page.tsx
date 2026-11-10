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
    "A $150 guided football service, reserved through an in-person consultation and paid in person. The Athlete Houze website never charges a card.",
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
