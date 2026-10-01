import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Compatibility view. Profile is no longer a separate product surface — its
 * saved identity, playing profile, and target schools are the Athlete Graph
 * Profile tab. The route stays live so existing bookmarks and links resolve.
 */
export default function ProfileCompatibilityPage() {
  redirect("/dashboard/athlete-graph?tab=profile");
}
