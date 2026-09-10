"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { acceptSupportInviteAction } from "@/app/actions/support-team-actions";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { InvitationPreview } from "@/lib/support-team/invitations";

/**
 * Each terminal state of an invitation gets its own explanation, because
 * "expired", "revoked", and "already used" call for different next steps.
 */
const CLOSED_COPY: Record<string, { title: string; body: string }> = {
  not_found: {
    title: "Invite not found",
    body: "This link is not valid. Ask the athlete to send a new secure invite. No athlete information is shown here.",
  },
  expired: {
    title: "This invite expired",
    body: "Invitations are time-limited on purpose. Ask the athlete for a fresh link.",
  },
  revoked: {
    title: "This invite was revoked",
    body: "The athlete removed this invitation, so it no longer grants any access.",
  },
  already_used: {
    title: "This invite was already used",
    body: "Someone has already accepted it. If that was you, sign in with the same account and open this link again to finish.",
  },
  superseded: {
    title: "This invite is out of date",
    body: "The role on this invitation changed after it was sent, so the link no longer applies. Ask for a new one.",
  },
};

export function InviteAcceptClient({
  token,
  preview,
}: {
  token: string;
  preview: InvitationPreview;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [selectionRetry, setSelectionRetry] = useState(false);

  const showContinuation =
    preview.status === "open" ||
    preview.status === "resumable" ||
    selectionRetry;

  if (!showContinuation) {
    const copy = CLOSED_COPY[preview.status] ?? CLOSED_COPY.not_found;
    return (
      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          Invitation
        </p>
        <h1 className="mt-2 font-display text-3xl text-white">{copy.title}</h1>
        <p className="mt-3 text-sm text-muted">{copy.body}</p>
      </GlassPanel>
    );
  }

  const openPreview =
    preview.status === "open" || preview.status === "resumable"
      ? preview
      : null;
  const isResume = preview.status === "resumable" || selectionRetry;

  return (
    <GlassPanel accentColor="#c9a962">
      <p className="font-hud text-xs uppercase tracking-wider text-gold">
        Support team invitation
      </p>
      <h1 className="mt-2 font-display text-3xl text-white">
        {isResume
          ? `Continue joining ${openPreview?.athleteDisplayName ?? "this athlete"}’s team`
          : `Join ${openPreview?.athleteDisplayName ?? "this athlete"}’s team`}
      </h1>
      {openPreview ? (
        <p className="mt-3 text-sm text-muted">
          Role: <span className="text-white">{openPreview.roleLabel}</span> · expires{" "}
          {new Date(openPreview.expiresAt).toLocaleDateString()}
        </p>
      ) : (
        <p className="mt-3 text-sm text-muted">
          Your access is ready. Select this athlete to finish.
        </p>
      )}
      <p className="mt-2 text-sm text-muted">
        {isResume
          ? "A previous attempt did not finish selecting this athlete. Continue to complete the remaining step. You will not see private fields outside your role."
          : "Accepting activates least-privilege access only. You will not see private fields outside your role. Parents cannot send athlete outreach. Coaches do not receive family or financial details."}
      </p>

      {error ? (
        <p className="mt-3 text-sm text-rose-200" role="alert">
          {error}
        </p>
      ) : null}

      {needsSignIn ? (
        <Link
          href={`/sign-in?redirect_url=${encodeURIComponent(`/invite/${token}`)}`}
          className="mt-6 inline-flex min-h-11 items-center rounded-sm bg-gold/20 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Sign in to accept
        </Link>
      ) : (
        <button
          type="button"
          disabled={pending}
          className="mt-6 min-h-11 rounded-sm bg-gold/20 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
          onClick={() => {
            setError(null);
            startTransition(async () => {
              try {
                const result = await acceptSupportInviteAction({ token });
                if (!result.success) {
                  if (result.reason === "signed_out") setNeedsSignIn(true);
                  if (result.reason === "selection_failed") {
                    setSelectionRetry(true);
                  }
                  setError(result.error);
                  return;
                }
                await router.push("/dashboard/support-team");
                router.refresh();
              } catch {
                setError(
                  "Could not finish accepting this invite. Try again, or ask the athlete for a fresh link.",
                );
              }
            });
          }}
        >
          {isResume ? "Continue" : "Accept invitation"}
        </button>
      )}
    </GlassPanel>
  );
}
