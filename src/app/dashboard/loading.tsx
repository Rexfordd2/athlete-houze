/**
 * Dashboard route-level loading state.
 *
 * Dashboard pages are `force-dynamic` and query Postgres on every request, so
 * without this the browser shows nothing until the server responds.
 */
export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-4"
      data-testid="dashboard-loading"
    >
      <span className="sr-only">Loading your dashboard…</span>
      <div className="h-8 w-56 animate-pulse rounded-lg bg-white/10 motion-reduce:animate-none" />
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            aria-hidden="true"
            className="h-32 animate-pulse rounded-xl border border-white/10 bg-graphite/40 motion-reduce:animate-none"
          />
        ))}
      </div>
    </div>
  );
}
