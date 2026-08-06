"use client";

import { useEffect } from "react";
import Link from "next/link";

/**
 * Dashboard error boundary.
 *
 * Without this, any thrown server error renders the framework default page.
 * The most likely production cause is required migrations not being applied
 * yet, which would otherwise repeat on every navigation with no way out. This
 * gives a recovery action and a route away from the failing surface.
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Message text is not rendered — it can contain internal details.
    console.error("[dashboard] render failed", error.digest ?? error.name);
  }, [error]);

  return (
    <div
      role="alert"
      aria-labelledby="dashboard-error-heading"
      className="mx-auto max-w-xl space-y-4 rounded-xl border border-white/10 bg-graphite/50 p-6"
    >
      <h1
        id="dashboard-error-heading"
        className="font-display text-2xl text-white"
      >
        This page could not load
      </h1>
      <p className="text-sm text-muted">
        Something went wrong loading this dashboard surface. Your profile,
        Recruiting Board, and saved work are unchanged.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg border border-gold/60 px-4 py-2 text-sm text-gold transition hover:bg-gold/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          Try again
        </button>
        <Link
          href="/dashboard"
          className="rounded-lg border border-white/20 px-4 py-2 text-sm text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          Back to overview
        </Link>
      </div>
      {error.digest ? (
        <p className="text-xs text-muted">
          Reference for support: <code>{error.digest}</code>
        </p>
      ) : null}
    </div>
  );
}
