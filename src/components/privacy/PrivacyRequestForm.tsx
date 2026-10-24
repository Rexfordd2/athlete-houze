"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { HydrationSafeInput, HydrationSafeTextarea } from "@/components/ui/HydrationSafeField";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import { submitDataSubjectRequestAction } from "@/app/actions/privacy-actions";

export function PrivacyRequestForm() {
  const [requestType, setRequestType] = useState<"delete" | "export">("export");
  const [contactEmail, setContactEmail] = useState("");
  const [athleteRef, setAthleteRef] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [notes, setNotes] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);
    startTransition(async () => {
      const result = await submitDataSubjectRequestAction({
        requestType,
        contactEmail,
        athleteRef: athleteRef || undefined,
        sessionId: sessionId || undefined,
        notes: notes || undefined,
      });
      if (result.success) {
        setMessage(result.message);
        setNotes("");
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <GlassPanel className="mx-auto max-w-xl space-y-4 p-6">
      <p className="text-sm text-muted">
        Requests enter an <strong className="text-white">operator-reviewed queue</strong>.
        Submitting does not automatically delete or export data. Identity and authority
        verification are required before a request is fulfilled.
      </p>
      <form onSubmit={onSubmit} className="space-y-4">
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Request type</span>
          <select
            className="w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
            value={requestType}
            onChange={(e) =>
              setRequestType(e.target.value as "delete" | "export")
            }
          >
            <option value="export">Export request</option>
            <option value="delete">Deletion request</option>
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Contact email</span>
          <HydrationSafeInput
            required
            type="email"
            className="w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
            value={contactEmail}
            onValue={setContactEmail}
            autoComplete="email"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Athlete reference (optional)</span>
          <HydrationSafeInput
            type="text"
            className="w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
            value={athleteRef}
            onValue={setAthleteRef}
            placeholder="Name or demo label"
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Session id (optional)</span>
          <HydrationSafeInput
            type="text"
            className="w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
            value={sessionId}
            onValue={setSessionId}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Notes (optional — avoid sharing unnecessary PII)</span>
          <HydrationSafeTextarea
            className="min-h-[88px] w-full rounded-sm border border-white/15 bg-carbon px-3 py-2 text-white"
            value={notes}
            onValue={setNotes}
            maxLength={2000}
          />
        </label>
        {error ? <p className="text-sm text-red-300">{error}</p> : null}
        {message ? <p className="text-sm text-emerald-300">{message}</p> : null}
        <GlowButton type="submit" disabled={pending}>
          {pending ? "Submitting…" : "Submit request"}
        </GlowButton>
      </form>
      <p className="text-xs text-muted">
        See also{" "}
        <Link href="/privacy" className="text-electric hover:underline">
          Privacy
        </Link>{" "}
        and{" "}
        <Link href="/terms" className="text-electric hover:underline">
          Terms
        </Link>
        .
      </p>
    </GlassPanel>
  );
}
