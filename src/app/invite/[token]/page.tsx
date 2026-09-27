import type { Metadata } from "next";
import { db } from "@/db/client";
import { InviteAcceptClient } from "@/components/support-team/InviteAcceptClient";
import { getOwnershipStore } from "@/lib/auth";
import { getOptionalAuthenticatedIdentity } from "@/lib/auth/identity";
import {
  previewSupportInvitation,
  type InvitationPreview,
} from "@/lib/support-team/invitations";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: "Support team invitation — Athlete Houze",
};

export const dynamic = "force-dynamic";

interface InvitePageProps {
  params: Promise<{ token: string }>;
}

/**
 * Resolve the invite by token hash.
 *
 * The token identifies the athlete it was issued for, so an invitee with no
 * athlete of their own lands on the right team. Nothing is created here and
 * nothing is written — acceptance happens in the action, as the signed-in
 * invitee. Only the athlete's display name and the offered role are shown,
 * which is what the token already implies.
 *
 * A signed-in claimant sees whether the invite is still open, needs a partial
 * recovery, only needs the invited athlete selected, or is already complete.
 * That lookup is read-only: an anonymous visitor is never written into the
 * users table just to preview a link, and another account is not told whether
 * access was finished.
 */
export default async function InviteAcceptPage({ params }: InvitePageProps) {
  const { token } = await params;
  const viewerUserId = await resolvePreviewViewerUserId();

  let preview: InvitationPreview;
  try {
    preview = await previewSupportInvitation(db, token, {
      viewerUserId,
      store: viewerUserId ? getOwnershipStore() : null,
    });
  } catch {
    preview = { status: "not_found" };
  }

  return (
    <div className="min-h-screen bg-carbon">
      <main className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <InviteAcceptClient token={token} preview={preview} />
      </main>
    </div>
  );
}

async function resolvePreviewViewerUserId(): Promise<string | null> {
  const identity = await getOptionalAuthenticatedIdentity();
  if (!identity.authenticated) return null;
  try {
    const user = await getOwnershipStore().findUserByClerkSubject(
      identity.subject,
    );
    return user?.id ?? null;
  } catch {
    return null;
  }
}
