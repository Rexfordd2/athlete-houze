import Link from "next/link";
import { redirect } from "next/navigation";
import { db, withDbTimeout } from "@/db/client";
import { RetrySurfaceButton } from "@/components/athlete-houze/RetrySurfaceButton";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { loadGraphSourcesTab } from "@/lib/athlete-graph/load-graph-sources";
import { graphConnectionPhrase } from "@/lib/integrations/inventory";
import { PARTNER_VERTICALS } from "@/lib/integrations/partner-onboarding";
import { canWriteAthleteResource } from "@/lib/auth/athlete-authorization";
import { loadExternalAppsView } from "@/lib/integrations/external/store";
import { callbackResultMessage } from "@/lib/integrations/external/view";
import { OutsideAppsPanel } from "@/components/dashboard/OutsideAppsPanel";

export const dynamic = "force-dynamic";

const INTERNAL_SOURCES = new Set([
  "athlete_houze",
  "athlete_ledger",
  "recruiting_board",
  "recruiting_fitmap",
]);

/**
 * Authorized directory. Existing ecosystem sources are read-only and project
 * the same per-athlete inventory as Graph Sources; a planned app is never
 * presented as Connected. "Your other sports apps" lets an owner with consent
 * rights add profile links, upload exports, or connect Polar or WHOOP through
 * the outside-app routes. No token or raw source record reaches the browser.
 */
export default async function ConnectedAppsPage({
  searchParams,
}: {
  searchParams: Promise<{ external?: string; result?: string }>;
}) {
  const access = await requirePageAthleteAccess({ resource: "journey" });
  if (access.athleteId === DEMO_ATHLETE_ID) redirect("/dashboard/access-denied");
  const params = await searchParams;

  const [state, outsideApps] = await Promise.all([
    withDbTimeout(loadGraphSourcesTab(db, access.athleteId), 12_000, "connected apps").catch(
      () => null,
    ),
    // Outside apps are optional: if migration 0043 isn't applied yet, the rest
    // of the page still renders and this section is left out.
    withDbTimeout(loadExternalAppsView(db, access.athleteId), 12_000, "outside apps").catch(
      () => null,
    ),
  ]);

  if (!state) {
    return (
      <section className="max-w-4xl space-y-4">
        <h1 className="font-display text-3xl text-white">Connected Apps</h1>
        <p role="alert" className="text-sm text-muted">
          Your connection statuses could not be loaded. No connection state has been inferred.
        </p>
        <RetrySurfaceButton />
      </section>
    );
  }

  const sources = state.integrations.filter((item) => !INTERNAL_SOURCES.has(item.source));

  return (
    <div className="max-w-5xl space-y-8">
      <header className="space-y-3">
        <p className="font-hud text-xs uppercase tracking-[0.22em] text-gold">
          Athlete ecosystem
        </p>
        <h1 className="font-display text-3xl text-white">Connected Apps</h1>
        <p className="max-w-3xl text-sm leading-relaxed text-white/75">
          Keep your athlete record in one place while specialized recruiting,
          training, analytics, and team-management apps do their own work.
          A code integration, pairing alone, or synthetic test never makes a source Connected.
        </p>
        <Link
          href="/dashboard/athlete-graph?tab=sources"
          className="inline-flex min-h-11 items-center text-sm text-gold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          View Graph sources and evidence
        </Link>
      </header>

      <section aria-labelledby="available-sources-heading" className="space-y-4">
        <h2 id="available-sources-heading" className="font-display text-xl text-white">
          Existing source integrations
        </h2>
        <p className="text-sm text-muted">
          Statuses are scoped to your selected athlete and verified evidence.
          Planned services cannot receive your data through this page.
        </p>
        <ul className="grid gap-3 md:grid-cols-2">
          {sources.map((source) => (
            <li
              key={source.source}
              data-connected-app={source.source}
              data-connected-app-status={source.currentStatus}
              className="space-y-3 rounded-sm border border-white/15 bg-black/20 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h3 className="text-sm font-semibold text-white">{source.product}</h3>
                <span className="rounded-sm border border-white/20 px-2 py-1 font-hud text-[10px] uppercase tracking-wide text-gold">
                  {source.currentStatus}
                </span>
              </div>
              <p className="text-xs text-white/75">{graphConnectionPhrase(source)}</p>
              <p className="text-sm text-muted">{source.reason}</p>
              <p className="text-xs text-muted">
                {source.reportCount} stored report{source.reportCount === 1 ? "" : "s"}
                {source.lastSyncAt ? (
                  <>
                    {" · latest "}
                    <time dateTime={source.lastSyncAt}>
                      {source.lastSyncAt.slice(0, 10)} UTC
                    </time>
                  </>
                ) : (
                  " · no successful sync"
                )}
              </p>
              {source.availableData.length > 0 ? (
                <p className="text-xs text-muted">
                  Data scope: {source.availableData.join(", ")}
                </p>
              ) : null}
              {source.source === "vanta" || source.source === "nil_roster" ? (
                <Link
                  href="/dashboard/intelligence?tab=evidence"
                  className="inline-flex min-h-11 items-center text-sm text-gold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                >
                  Review pairing and consent
                </Link>
              ) : (
                <p className="text-xs text-muted">
                  No self-service connection is available here yet.
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      {outsideApps ? (
        <OutsideAppsPanel
          athleteId={access.athleteId}
          canManage={canWriteAthleteResource(access.relationship, "consent")}
          view={outsideApps}
          notice={callbackResultMessage(params.external, params.result)}
        />
      ) : null}

      <section aria-labelledby="partner-verticals-heading" className="space-y-4">
        <h2 id="partner-verticals-heading" className="font-display text-xl text-white">
          More types of apps
        </h2>
        <p className="text-sm text-muted">
          These are integration categories we intend to support, not connected providers.
          Each new partner requires technical review, account mapping, and athlete or guardian consent.
        </p>
        <ul className="grid gap-3 md:grid-cols-2">
          {PARTNER_VERTICALS.map((vertical) => (
            <li key={vertical.id} className="rounded-sm border border-white/10 bg-black/20 p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-white">{vertical.label}</h3>
                <span className="font-hud text-[10px] uppercase tracking-wide text-muted">Planned</span>
              </div>
              <p className="mt-2 text-sm text-muted">{vertical.description}</p>
            </li>
          ))}
        </ul>
      </section>

      <p className="border-t border-white/10 pt-4 text-xs text-muted">
        Athlete Houze does not automatically contact coaches or share private health records.
        Revoke an existing supported source through its connection controls in Intelligence.
      </p>
    </div>
  );
}
