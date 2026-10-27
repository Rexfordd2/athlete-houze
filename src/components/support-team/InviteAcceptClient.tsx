"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import {
  acceptSupportInviteAction,
  selectInvitedAthleteFromInviteAction,
} from "@/app/actions/support-team-actions";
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

const SUPPORT_TEAM_PATH = "/dashboard/support-team";

function subscribeToHydration() {
  return () => {};
}

/**
 * The server renders in UTC, so a browser west of UTC can see a different
 * calendar day for the same instant. Hydration uses the UTC date and the
 * render after it switches to the viewer's local date.
 */
export function InviteExpiryDate({ expiresAt }: { expiresAt: string }) {
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const instant = new Date(expiresAt);
  if (Number.isNaN(instant.getTime())) return <span>soon</span>;
  if (!hydrated) {
    return (
      <time dateTime={expiresAt}>
        {instant.toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" })} UTC
      </time>
    );
  }
  return (
    <time dateTime={expiresAt}>
      {instant.toLocaleDateString(undefined, { dateStyle: "medium" })}
    </time>
  );
}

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

  const named =
    preview.status === "open" ||
    preview.status === "recovery_required" ||
    preview.status === "athlete_selection_required" ||
    preview.status === "complete"
      ? preview
      : null;

  const mode = selectionRetry
    ? "selection"
    : preview.status === "athlete_selection_required"
      ? "selection"
      : preview.status === "complete"
        ? "complete"
        : preview.status === "recovery_required"
          ? "recovery"
          : preview.status === "open"
            ? "open"
            : "closed";

  if (mode === "closed" || !named) {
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

  const athleteName = named.athleteDisplayName || "this athlete";
  const title =
    mode === "complete"
      ? `You're already on ${athleteName}'s support team.`
      : mode === "selection"
        ? `Switch to ${athleteName}'s support team.`
        : mode === "recovery"
          ? `Continue joining ${athleteName}'s team`
          : `Join ${athleteName}'s team`;
  const body =
    mode === "complete"
      ? "Your access is already in place. Opening the support team does not accept this invite again."
      : mode === "selection"
        ? "Your access is ready. This workspace is showing a different athlete, so choose this one to open their support team."
        : mode === "recovery"
          ? "A previous attempt did not finish selecting this athlete. Continue to complete the remaining step. You will not see private fields outside your role."
          : "Accepting activates least-privilege access only. You will not see private fields outside your role. Parents cannot send athlete outreach. Coaches do not receive family or financial details.";

  function run(action: "accept" | "select") {
    setError(null);
    startTransition(async () => {
      try {
        const result =
          action === "select"
            ? await selectInvitedAthleteFromInviteAction({ token })
            : await acceptSupportInviteAction({ token });
        if (!result.success) {
          if (result.reason === "signed_out") setNeedsSignIn(true);
          if (result.reason === "selection_failed") setSelectionRetry(true);
          setError(result.error);
          return;
        }
        await router.push(SUPPORT_TEAM_PATH);
        router.refresh();
      } catch {
        setError(
          "Could not finish accepting this invite. Try again, or ask the athlete for a fresh link.",
        );
      }
    });
  }

  return (
    <div
      ref={(node) => {
        node?.setAttribute("data-invite-hydrated", "true");
      }}
    >
    <GlassPanel accentColor="#c9a962">
      <p className="font-hud text-xs uppercase tracking-wider text-gold">
        Support team invitation
      </p>
      <h1 className="mt-2 font-display text-3xl text-white">{title}</h1>
      <p className="mt-3 text-sm text-muted">
        Role: <span className="text-white">{named.roleLabel}</span> · expires{" "}
        <InviteExpiryDate expiresAt={named.expiresAt} />
      </p>
      <p className="mt-2 text-sm text-muted">{body}</p>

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
      ) : mode === "complete" ? (
        <Link
          href={SUPPORT_TEAM_PATH}
          className="mt-6 inline-flex min-h-11 items-center rounded-sm bg-gold/20 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Open support team
        </Link>
      ) : (
        <button
          type="button"
          disabled={pending}
          className="mt-6 min-h-11 rounded-sm bg-gold/20 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
          onClick={() => run(mode === "selection" ? "select" : "accept")}
        >
          {mode === "selection"
            ? "Open this athlete's support team"
            : mode === "recovery"
              ? "Continue"
              : "Accept invitation"}
        </button>
      )}
    </GlassPanel>
    </div>
  );
}
