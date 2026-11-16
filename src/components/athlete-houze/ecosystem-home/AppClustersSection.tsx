import {
  FIRST_PARTY_APPS,
  HOME_SECTION_IDS,
  dataLinkStatus,
  displayHost,
  type FirstPartyApp,
} from "@/lib/athlete-houze/ecosystem-home";
import { cn } from "@/lib/cn";
import { AvailabilityBadge, DataLinkBadge } from "./badges";
import { ExternalLink } from "./ExternalLink";

function AppCard({ app }: { app: FirstPartyApp }) {
  const link = dataLinkStatus(app.provider);
  const featured = app.featured === true;

  return (
    <li
      data-first-party-app={app.provider}
      className={cn(
        "relative flex flex-col overflow-hidden rounded-2xl border p-6 md:p-7",
        featured
          ? "border-gold/40 bg-gradient-to-br from-graphite via-graphite/80 to-carbon shadow-[0_0_60px_rgba(201,169,98,0.12)] md:col-span-2 md:p-9"
          : "border-white/10 bg-graphite/50",
      )}
    >
      {featured ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_0%,rgba(201,169,98,0.16),transparent_55%)]"
        />
      ) : null}
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <p className="font-hud text-xs font-semibold uppercase tracking-[0.2em] text-electric">
          {app.category}
        </p>
        <div className="flex items-center gap-2">
          {featured ? (
            <span className="font-hud text-[11px] font-semibold uppercase tracking-wider text-gold">
              Featured
            </span>
          ) : null}
          <AvailabilityBadge availability={app.availability} />
        </div>
      </div>

      <div className={cn("relative", featured && "md:grid md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] md:gap-10")}>
        <div>
          <h3
            className={cn(
              "mt-4 font-display uppercase tracking-wide text-white",
              featured ? "text-2xl md:text-3xl" : "text-xl",
            )}
          >
            {app.name}
          </h3>
          <p
            className={cn(
              "mt-3 leading-relaxed text-white/80",
              featured ? "text-base md:text-lg" : "text-sm",
            )}
          >
            {app.summary}
          </p>
        </div>

        <dl className={cn("mt-5 space-y-3 text-sm", featured && "md:mt-6")}>
          <div>
            <dt className="font-hud text-xs font-semibold uppercase tracking-wider text-muted">
              Built for
            </dt>
            <dd className="mt-1 text-white/85">{app.audience}</dd>
          </div>
          <div>
            <dt className="font-hud text-xs font-semibold uppercase tracking-wider text-muted">
              With Athlete Houze
            </dt>
            <dd className="mt-1 space-y-1">
              <DataLinkBadge status={link} />
              <p className="text-white/70">{link.detail}</p>
              <p className="text-white/70">{app.sharedEvidence}</p>
            </dd>
          </div>
        </dl>
      </div>

      <div className="relative mt-6 flex flex-1 flex-wrap items-end gap-x-4 gap-y-2">
        <ExternalLink
          href={app.url}
          kind="first-party-app"
          className={cn(
            "inline-flex min-h-11 items-center rounded-lg px-5 py-2.5 font-hud text-sm font-semibold uppercase tracking-wider transition",
            featured
              ? "bg-gradient-to-r from-gold to-gold-dark text-carbon hover:shadow-[0_0_30px_rgba(201,169,98,0.45)]"
              : "border border-electric/40 bg-electric/10 text-electric hover:bg-electric/20",
          )}
        >
          Open {app.name}
        </ExternalLink>
        <span className="font-hud text-xs tracking-wide text-muted">{displayHost(app.url)}</span>
      </div>
    </li>
  );
}

export function AppClustersSection() {
  return (
    <section
      id={HOME_SECTION_IDS.apps}
      aria-labelledby="apps-heading"
      className="scroll-mt-24 border-t border-white/10 bg-graphite/20 py-16 md:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <p className="font-hud text-xs font-semibold uppercase tracking-[0.25em] text-gold">
          Founder-built applications
        </p>
        <h2
          id="apps-heading"
          className="mt-3 font-display text-2xl uppercase leading-tight tracking-wide text-white md:text-4xl"
        >
          The Athlete Houze ecosystem
        </h2>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-white/75">
          Five first-party applications, each built for specialized work. Companion account and
          saved-progress services are being restored. Start with the free Opportunity Scan and
          check each app&apos;s availability before relying on saved progress.
        </p>

        <ul className="mt-10 grid gap-5 md:grid-cols-2">
          {FIRST_PARTY_APPS.map((app) => (
            <AppCard key={app.provider} app={app} />
          ))}
        </ul>

        <p className="mt-8 max-w-4xl text-sm leading-relaxed text-white/65">
          The badge in each card&apos;s corner describes the app itself. &ldquo;With Athlete
          Houze&rdquo; describes whether Athlete Houze can receive that app&apos;s approved
          evidence — not whether any particular athlete is connected. Each app opens in a new tab.
        </p>
      </div>
    </section>
  );
}
