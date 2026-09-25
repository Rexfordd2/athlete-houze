import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ExperienceTransitionPage } from "@/components/athlete-houze/ExperienceTransitionPage";
import { getOptionalAuthenticatedIdentity } from "@/lib/auth/identity";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";

/**
 * Retired Connected Experience bookmark.
 *
 * The session-only Command Center used to live here, which gave athletes a
 * second product whose answers vanished on refresh. The URL is kept for
 * bookmarks: signed-in athletes go straight to their workspace, and everyone
 * else gets a short account prompt. force-dynamic because the answer depends
 * on the session.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your athlete workspace · Athlete Houze",
  description:
    "Athlete Houze now uses a private athlete workspace so your approved progress can carry forward.",
};

export default async function ExperiencePage() {
  const identity = await getOptionalAuthenticatedIdentity();
  if (identity.authenticated) {
    redirect("/dashboard");
  }
  return (
    <ExperienceTransitionPage
      privateSavingEnabled={isPrivateOnboardingLegalAllowed()}
    />
  );
}
