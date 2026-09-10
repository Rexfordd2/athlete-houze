"use client";

import { useState, useTransition } from "react";

export function GamespeedPassportApprovalButton({
  athleteId,
  evidenceId,
  approved,
}: {
  athleteId: string;
  evidenceId: string;
  approved: boolean;
}) {
  const [isApproved, setIsApproved] = useState(approved);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle() {
    setMessage(null);
    const next = !isApproved;
    startTransition(async () => {
      const res = await fetch(
        `/api/athletes/${athleteId}/graph-evidence/${evidenceId}/passport-approval`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ approve: next }),
        },
      );
      if (!res.ok) {
        setMessage("Could not update Passport approval.");
        return;
      }
      setIsApproved(next);
    });
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-3 font-hud text-[10px] uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
        onClick={toggle}
        disabled={pending}
      >
        {isApproved ? "Remove from Passport" : "Approve for Passport"}
      </button>
      <p className="mt-1 text-xs text-muted">
        {isApproved
          ? "This GameSpeed round is share-safe on Passport."
          : "Private until you approve. App-recorded practice, not verified football performance."}
      </p>
      {message ? <p className="text-xs text-amber-200">{message}</p> : null}
    </div>
  );
}
