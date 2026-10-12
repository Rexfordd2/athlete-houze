import type { ReactNode } from "react";
import {
  DEFERRED_PORTFOLIO_PROVIDERS,
  NIL_ROSTER_PORTFOLIO_NOTE,
  PORTFOLIO_PROVIDER_POSTURE,
  type PortfolioLinkProjection,
  type PortfolioProjection,
} from "@/lib/portfolio-links";

function utcDay(iso: string): string {
  return iso.slice(0, 10);
}

function LinkRecord({ record }: { record: PortfolioLinkProjection }) {
  return (
    <article
      className="space-y-2 rounded-sm border border-white/10 bg-white/[0.03] p-3"
      data-portfolio-record={record.id}
      data-portfolio-provider={record.provider}
      data-portfolio-relationship={record.relationship}
      data-portfolio-sync={record.providerSync}
      data-portfolio-standing={record.standing}
    >
      <header className="space-y-1">
        <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-electric">
          {record.providerLabel}
        </p>
        <p className="text-sm text-white">{record.relationshipLabel}</p>
        <p className="text-xs text-amber-200/90">
          Provider data sync: {record.providerSyncLabel}
        </p>
      </header>
      <dl className="space-y-1 text-sm text-white/80">
        <div>
          <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            Source URL
          </dt>
          <dd>
            <a
              href={record.canonicalUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-portfolio-source-url={record.canonicalUrl}
              className="break-all text-electric underline-offset-2 hover:underline"
            >
              {record.canonicalUrl}
            </a>
          </dd>
        </div>
        <div>
          <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            Captured
          </dt>
          <dd data-portfolio-captured-at={record.capturedAt}>
            {utcDay(record.capturedAt)} UTC
          </dd>
        </div>
        <div>
          <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            Supplied by
          </dt>
          <dd data-portfolio-supplied-by={record.suppliedByLabel}>
            {record.suppliedByLabel}
          </dd>
        </div>
        <div>
          <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            Verified
          </dt>
          <dd data-portfolio-verified="true">{record.verified}</dd>
        </div>
        <div>
          <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
            Expires / recheck
          </dt>
          <dd data-portfolio-recheck={record.recheckBy}>
            {utcDay(record.expiresAt)} UTC. {record.recheckPath}
          </dd>
        </div>
        {record.importStatement ? (
          <div>
            <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              Label you typed
            </dt>
            <dd data-portfolio-import={record.importStatement}>
              {record.importStatement}
            </dd>
          </div>
        ) : null}
      </dl>
    </article>
  );
}

/**
 * Saved links, the one next step, and the provider status sheet.
 *
 * The five answers sit above `children`, which is where a save or import
 * control is mounted.
 */
export function PortfolioLinksPanel({
  projection,
  athleteLabel = "You",
  children,
}: {
  projection: PortfolioProjection;
  athleteLabel?: string;
  children?: ReactNode;
}) {
  const next = projection.nextAction;
  return (
    <section className="space-y-4" data-portfolio-links="true">
      <header className="space-y-1">
        <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-gold">
          Film and profile links
        </p>
        <h2 className="font-display text-xl text-white">
          Links {athleteLabel} already created
        </h2>
        <p className="text-sm leading-relaxed text-white/70">
          These are links you paste. Athlete Houze does not sign in to Hudl or
          SportsRecruits, and a public URL is not a data connection.
        </p>
        {projection.consent === "withdrawn" ? (
          <p className="text-sm text-amber-200" data-portfolio-consent="withdrawn">
            Consent is withdrawn. These links are hidden from everyone else.
          </p>
        ) : null}
      </header>

      {projection.records.length > 0 ? (
        <div className="space-y-3">
          {projection.records.map((record) => (
            <LinkRecord key={record.id} record={record} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-white/70" data-portfolio-empty="true">
          No film or profile link is saved yet.
        </p>
      )}

      <section
        aria-labelledby={`portfolio-next-${next.id}`}
        className="space-y-3 rounded-sm border border-electric/30 bg-electric/[0.04] p-4"
        data-portfolio-next={next.id}
        data-live-sync="false"
      >
        <h3
          id={`portfolio-next-${next.id}`}
          className="font-display text-lg text-white"
        >
          {next.taskLabel}
        </h3>
        <dl className="space-y-3 text-sm">
          <div data-portfolio-why="true">
            <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              Why this now
            </dt>
            <dd className="text-white/85">{next.reason}</dd>
          </div>
          <div data-portfolio-done="true">
            <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              Done when
            </dt>
            <dd className="text-white/85">{next.completionDefinition}</dd>
          </div>
          <div data-portfolio-connection="true">
            <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              Connection
            </dt>
            <dd className="text-white/85">
              <span data-portfolio-next-relationship={next.relationship}>
                {next.relationshipLabel}
              </span>
              {" · "}
              <span data-portfolio-next-sync={next.providerSync}>
                {next.providerSyncLabel}
              </span>
            </dd>
          </div>
          <div data-portfolio-sync-explanation="true">
            <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              What comes back to Athlete Houze
            </dt>
            <dd className="text-white/85">{next.syncExplanation}</dd>
          </div>
          <div data-portfolio-return="true">
            <dt className="font-hud text-[10px] uppercase tracking-[0.18em] text-muted">
              How you get back
            </dt>
            <dd className="text-white/70">{next.returnInstruction}</dd>
          </div>
        </dl>
        <p className="text-sm text-white/70" data-portfolio-manual="true">
          {next.manualFallback}
        </p>
        <p className="text-xs text-white/60">
          Connected with real approved data sync: not used.
        </p>
        {children ? <div data-portfolio-controls="true">{children}</div> : null}
      </section>

      <details className="rounded-sm border border-white/10 p-3">
        <summary className="cursor-pointer text-sm text-white">
          Provider status
        </summary>
        <ul className="mt-3 space-y-3">
          {PORTFOLIO_PROVIDER_POSTURE.map((row) => (
            <li key={row.provider} data-provider-posture={row.provider}>
              <p className="text-sm text-white">
                {row.product}: {row.syncStatus}
              </p>
              <p className="text-xs leading-relaxed text-white/70">{row.why}</p>
              <p className="text-xs leading-relaxed text-white/60">
                Permission needed: {row.permissionNeeded}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-white/60">{NIL_ROSTER_PORTFOLIO_NOTE}</p>
        <p className="mt-2 text-xs text-white/60" data-deferred-providers="true">
          Deferred: {DEFERRED_PORTFOLIO_PROVIDERS.map((row) => row.product).join(", ")}.
        </p>
      </details>
    </section>
  );
}
