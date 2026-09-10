import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Compatibility view. Progress is now the Athlete Graph Progress tab, which
 * reads momentum, measured trends, and blockers from the canonical graph. The
 * route stays live so existing bookmarks and links resolve.
 */
export default function AthleteProgressCompatibilityPage() {
  redirect("/dashboard/athlete-graph?tab=progress");
}
