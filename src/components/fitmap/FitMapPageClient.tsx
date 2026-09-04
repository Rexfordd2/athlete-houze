"use client";

import dynamic from "next/dynamic";

/**
 * Keep the FitMap document GET off the College Fit / comparison client graph
 * so dashboard isolates stay inside the Worker CPU budget.
 */
const FitMapPage = dynamic(
  () =>
    import("@/components/fitmap/FitMapPage").then((m) => ({
      default: m.FitMapPage,
    })),
  {
    ssr: false,
    loading: () => (
      <div
        className="rounded-sm border border-white/10 bg-graphite/40 px-4 py-8"
        role="status"
        aria-live="polite"
      >
        <p className="font-hud text-xs uppercase tracking-wider text-muted animate-pulse">
          Loading FitMap…
        </p>
      </div>
    ),
  },
);

export function FitMapPageClient() {
  return <FitMapPage />;
}
