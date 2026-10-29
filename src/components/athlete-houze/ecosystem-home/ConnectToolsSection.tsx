import {
  CONNECTION_LEVELS,
  EXTERNAL_PLATFORMS,
  EXTERNAL_PLATFORM_LINK_STATUS,
  HOME_SECTION_IDS,
  displayHost,
  type ConnectionLevelStatus,
} from "@/lib/athlete-houze/ecosystem-home";
import { cn } from "@/lib/cn";
import { DataLinkDot } from "./badges";
import { ExternalLink } from "./ExternalLink";

const LEVEL_STYLE: Record<ConnectionLevelStatus, string> = {
  available: "border-emerald/40 bg-emerald/10 text-emerald",
  first_party_only: "border-gold/40 bg-gold/10 text-gold",
  not_offered: "border-white/20 bg-white/5 text-white/70",
};

export function ConnectToolsSection() {
  return (
    <section
      id={HOME_SECTION_IDS.connect}
      aria-labelledby="connect-heading"
      className="scroll-mt-24 border-t border-white/10 bg-carbon py-16 md:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <p className="font-hud text-xs font-semibold uppercase tracking-[0.25em] text-gold">
          Works alongside the platforms you already use
        </p>
        <h2
          id="connect-heading"
          className="mt-3 max-w-4xl font-display text-2xl uppercase leading-tight tracking-wide text-white text-balance md:text-4xl"
        >
          Your tools. Your data. One athlete intelligence hub.
        </h2>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-white/75">
          Keep using the platforms your team and recruiters already know. Bring your athlete links
          and verified evidence together in Athlete Houze — without handing anyone a password.
        </p>

        <h3 className="mt-12 font-hud text-sm font-semibold uppercase tracking-[0.2em] text-electric">
          Four ways information can reach your record
        </h3>
        <ol className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {CONNECTION_LEVELS.map((level, index) => (
            <li
              key={level.id}
              data-connection-level={level.id}
              data-connection-status={level.status}
              className="flex flex-col rounded-xl border border-white/10 bg-graphite/50 p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  aria-hidden
                  className="font-display text-2xl leading-none text-white/60"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span
                  className={cn(
                    "inline-flex rounded-full border px-2.5 py-0.5 font-hud text-[11px] font-semibold uppercase tracking-wider",
                    LEVEL_STYLE[level.status],
                  )}
                >
                  {level.statusLabel}
                </span>
              </div>
              <p className="mt-4 font-display text-sm tracking-wide text-white md:text-base">
                {level.title}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-white/70">{level.body}</p>
            </li>
          ))}
        </ol>

        <h3 className="mt-14 font-hud text-sm font-semibold uppercase tracking-[0.2em] text-electric">
          Platforms athletes already use
        </h3>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {EXTERNAL_PLATFORMS.map((platform) => (
            <li
              key={platform.id}
              data-external-platform={platform.id}
              className="flex flex-col rounded-xl border border-white/10 bg-black/20 p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display text-base tracking-wide text-white">
                    {platform.name}
                  </p>
                  <p className="mt-1 text-sm text-white/70">{platform.role}</p>
                </div>
                <span
                  data-data-link={EXTERNAL_PLATFORM_LINK_STATUS.tone}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 px-2.5 py-0.5 font-hud text-[11px] font-semibold uppercase tracking-wider text-white/80"
                >
                  <DataLinkDot tone={EXTERNAL_PLATFORM_LINK_STATUS.tone} className="h-1.5 w-1.5" />
                  {EXTERNAL_PLATFORM_LINK_STATUS.label}
                </span>
              </div>
              <p className="mt-4 flex-1 text-sm leading-relaxed text-white/85">
                {platform.withAthleteHouze}{" "}
                <span className="text-white/60">{EXTERNAL_PLATFORM_LINK_STATUS.detail}</span>
              </p>
              <ExternalLink
                href={platform.url}
                kind="external-platform"
                className="mt-4 inline-flex min-h-11 items-center self-start rounded-sm font-hud text-xs font-semibold uppercase tracking-wider text-electric transition hover:text-white"
              >
                Visit {platform.name}
                <span className="ml-2 normal-case tracking-normal text-white/70">
                  {displayHost(platform.url)}
                </span>
              </ExternalLink>
            </li>
          ))}
        </ul>

        <p className="mt-8 max-w-4xl text-xs leading-relaxed text-white/60">
          Hudl, MaxPreps, Rivals, On3, 247Sports, SportsRecruits, and NCSA are trademarks of their
          respective owners. Athlete Houze is independent and is not affiliated with, endorsed by,
          or partnered with them. Athlete Houze does not scrape, import, or synchronize their
          data, and never asks for your login to another platform.
        </p>
      </div>
    </section>
  );
}
