import type { Metadata } from "next";
import { CommandCenterPage } from "@/components/session-athlete/CommandCenterPage";

/**
 * Public Session Athlete Command Center.
 * In-memory session only — no private athlete persistence.
 * force-dynamic avoids stale CDN HTML for a session-driven surface.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Connected Experience · Athlete Houze",
  description:
    "Session Command Center connecting Athlete Graph, Passport, Momentum, Autopilot, Recruiting Board, and Parent View from one browser-session athlete context.",
};

export default function ExperiencePage() {
  return <CommandCenterPage />;
}
