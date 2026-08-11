"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { acceptSupportInviteAction } from "@/app/actions/support-team-actions";
import { GlassPanel } from "@/components/ui/GlassPanel";

export function InviteAcceptClient({
  token,
  found,
  expired,
  roleLabel,
  athleteDisplayName,
}: {
  token: string;
  found: boolean;
  expired?: boolean;
  roleLabel?: string;
  athleteDisplayName?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!found) {
    return (
      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          Invitation
        </p>
        <h1 className="mt-2 font-display text-3xl text-white">
          {expired ? "This invite expired" : "Invite not found"}
        </h1>
        <p className="mt-3 text-sm text-muted">
          Ask the athlete for a new secure link. No private athlete data is shown
          here.
        </p>
      </GlassPanel>
    );
  }

  return (
    <GlassPanel accentColor="#c9a962">
      <p className="font-hud text-xs uppercase tracking-wider text-gold">
        Support team invitation
      </p>
      <h1 className="mt-2 font-display text-3xl text-white">
        Join {athleteDisplayName ?? "athlete"}’s team
      </h1>
      <p className="mt-3 text-sm text-muted">
        Role: <span className="text-white">{roleLabel ?? "Support member"}</span>
      </p>
      <p className="mt-2 text-sm text-muted">
        Accepting activates least-privilege access only. You will not see private
        fields outside your role. Parents cannot send athlete outreach. Coaches
        do not receive family or financial details.
      </p>
      {error ? (
        <p className="mt-3 text-sm text-red-200" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={pending}
        className="mt-6 min-h-11 rounded-sm bg-gold/20 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
        onClick={() => {
          startTransition(async () => {
            const result = await acceptSupportInviteAction({ token });
            if (!result.success) {
              setError(result.error);
              return;
            }
            router.push("/dashboard/support-team");
            router.refresh();
          });
        }}
      >
        Accept invitation
      </button>
    </GlassPanel>
  );
}
