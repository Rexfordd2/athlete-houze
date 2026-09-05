"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[dashboard] render failed", error.digest ?? error.name);
  }, [error]);

  return (
    <AthleteSurfaceState
      kind="server-error"
      title="This page could not load"
      body="Something went wrong loading this page. This is not a missing profile — Retry will not send you through Setup. Your Recruiting FitMap and saved work are unchanged."
    >
      <button
        type="button"
        onClick={reset}
        className="rounded-lg border border-gold/60 px-4 py-2 text-sm text-gold transition hover:bg-gold/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      >
        Retry
      </button>
      <Link
        href="/dashboard"
        className="rounded-lg border border-white/20 px-4 py-2 text-sm text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      >
        Back to Home
      </Link>
      {error.digest ? (
        <p className="basis-full text-xs text-muted">
          Reference for support: <code>{error.digest}</code>
        </p>
      ) : null}
    </AthleteSurfaceState>
  );
}
