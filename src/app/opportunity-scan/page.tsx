import type { Metadata } from "next";
import { OpportunityScanPage } from "@/components/launch/OpportunityScanPage";

export const metadata: Metadata = {
  title: "Free Athlete Opportunity Scan · Athlete Houze",
  description:
    "A free 3–5 minute guided-beta scan that organizes recruiting information into a clearer next step without promising an outcome.",
};

export default function AthleteOpportunityScanRoute() {
  return <OpportunityScanPage />;
}

