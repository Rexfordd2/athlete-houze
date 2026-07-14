import type { Metadata } from "next";
import { InviteAcceptClient } from "@/components/support-team/InviteAcceptClient";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  loadSupportTeamState,
  peekInvitation,
  saveSupportTeamState,
  stakeholderRoleLabel,
} from "@/lib/support-team";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Support team invitation — Athlete Houze",
};

export const dynamic = "force-dynamic";

interface InvitePageProps {
  params: Promise<{ token: string }>;
}

export default async function InviteAcceptPage({ params }: InvitePageProps) {
  const { token } = await params;
  const state = await loadSupportTeamState(DEMO_ATHLETE_ID, {
    athleteDisplayName: "Jaylen Carter",
    isYouth: true,
  });
  const peek = peekInvitation(state, token);
  await saveSupportTeamState(state);

  return (
    <div className="min-h-screen bg-carbon">
      <main className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <InviteAcceptClient
          token={token}
          found={peek.found}
          expired={peek.expired}
          athleteDisplayName={peek.athleteDisplayName}
          roleLabel={peek.role ? stakeholderRoleLabel(peek.role) : undefined}
        />
      </main>
    </div>
  );
}
