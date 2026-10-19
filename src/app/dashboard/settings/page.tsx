import Link from "next/link";
import { DashboardSettingsPanel } from "@/components/athlete-houze/DashboardSettingsPanel";
import { resolveActiveAthleteContext } from "@/lib/auth/active-athlete-context";

export const dynamic = "force-dynamic";

export default async function DashboardSettingsPage() {
  const context = await resolveActiveAthleteContext({ resource: "journey" });
  const canAddAthlete = context.status === "READY" && context.role === "guardian";

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <DashboardSettingsPanel />
      {canAddAthlete ? (
        <section className="space-y-2 rounded-sm border border-white/10 bg-white/[0.03] p-4">
          <h2 className="text-sm font-semibold text-white">Family athletes</h2>
          <p className="text-sm text-white/70">
            Each athlete keeps a separate profile, Graph, shortlist, and drafts.
          </p>
          <Link
            href="/dashboard/setup?add=athlete"
            prefetch={false}
            className="inline-flex min-h-11 items-center text-sm text-gold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Add another athlete
          </Link>
        </section>
      ) : null}
      <ul className="space-y-2 text-sm">
        <li>
          <Link
            href="/privacy"
            prefetch={false}
            className="text-gold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Privacy
          </Link>
        </li>
        <li>
          <Link
            href="/terms"
            prefetch={false}
            className="text-gold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Terms
          </Link>
        </li>
        <li>
          <Link
            href="/privacy/request"
            prefetch={false}
            className="text-gold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          >
            Data request
          </Link>
        </li>
      </ul>
    </div>
  );
}
