import type { Metadata } from "next";
import { FoundingAthletePilotPage } from "@/components/founding-athlete/FoundingAthletePilotPage";

/**
 * Public guardian-first Founding Athlete Pilot funnel.
 * Marketing + conversion only — no athlete application form, no private persistence.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Founding Athlete Pilot · Athlete Houze",
  description:
    "A guardian-first guided pilot that connects Athlete Houze session recruiting tools into a clear family action plan. Session-only demonstration. No athlete-data saving.",
};

export default function FoundingAthleteRoute() {
  return <FoundingAthletePilotPage />;
}
