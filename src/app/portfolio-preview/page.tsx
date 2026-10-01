import type { Metadata } from "next";
import { PortfolioPreviewPage } from "@/components/session-athlete/PortfolioPreviewPage";

/**
 * Public session-only NILRoster Portfolio Preview.
 * In-memory session athlete snapshot only — no private athlete persistence.
 * force-dynamic avoids stale CDN HTML for a session-driven surface.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "NILRoster Portfolio Preview · Athlete Houze",
  description:
    "Private session preview showing how existing recruiting evidence could be organized into a professional athletic identity. Not saved. Not published.",
};

export default function PortfolioPreviewRoute() {
  return <PortfolioPreviewPage />;
}
