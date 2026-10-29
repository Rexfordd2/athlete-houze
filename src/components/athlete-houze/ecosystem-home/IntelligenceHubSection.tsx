import { AHMonogram } from "@/components/brand/Logo";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import {
  DATA_JOURNEY,
  HOME_SECTION_IDS,
  HUB_TOOLS,
} from "@/lib/athlete-houze/ecosystem-home";
import { DataLinkDot } from "./badges";

const LEGEND = [
  {
    tone: "active",
    label: "Evidence link supported",
    body: "Athlete Houze can receive approved evidence from the app once an athlete's account is linked.",
  },
  {
    tone: "ready",
    label: "Pairing ready",
    body: "A one-time pairing code is supported. Nothing is shared until an athlete pairs.",
  },
  {
    tone: "planned",
    label: "Planned",
    body: "Future data sharing. No connection exists yet.",
  },
] as const;

export function IntelligenceHubSection() {
  return (
    <section
      id={HOME_SECTION_IDS.ecosystem}
      aria-labelledby="ecosystem-heading"
      className="scroll-mt-24 border-t border-white/10 bg-carbon py-16 md:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <p className="font-hud text-xs font-semibold uppercase tracking-[0.25em] text-gold">
          The intelligence hub
        </p>
        <h2
          id="ecosystem-heading"
          className="mt-3 max-w-3xl font-display text-2xl leading-tight text-white text-balance md:text-4xl"
        >
          Specialized apps do the work. Athlete Houze brings it together.
        </h2>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-white/75">
          Your Athlete Houze dashboard is the home base for one athlete. It organizes evidence,
          explains what it means, and suggests a next step a person can review — while each
          specialized app keeps doing what it does best.
        </p>

        <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)] lg:gap-10">
          <div
            data-testid="hub-dashboard"
            className="overflow-hidden rounded-2xl border border-white/10 bg-graphite/60 shadow-[0_0_60px_rgba(0,180,255,0.06)]"
          >
            <div className="flex items-center gap-2 border-b border-white/10 bg-black/30 px-4 py-3">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-white/15" />
              <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-white/15" />
              <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-gold/60" />
              <p className="ml-2 font-hud text-xs uppercase tracking-[0.2em] text-muted">
                Athlete Houze dashboard
              </p>
            </div>
            <ul className="grid gap-px bg-white/5 sm:grid-cols-2 md:grid-cols-3">
              <li
                data-hub-center
                className="order-first flex flex-col items-center justify-center bg-gradient-to-br from-gold/15 via-graphite to-carbon p-5 text-center md:order-none md:col-start-2 md:row-start-2"
              >
                <div aria-hidden className="h-10 w-10">
                  <AHMonogram />
                </div>
                <p className="mt-2 font-display text-sm tracking-[0.2em] text-white">
                  ATHLETE HOUZE
                </p>
                <p className="mt-1 font-hud text-xs font-semibold uppercase tracking-[0.18em] text-electric">
                  Intelligence hub
                </p>
                <p className="mt-2 text-xs leading-relaxed text-white/65">
                  One record for one athlete, connecting every tool.
                </p>
              </li>
              {HUB_TOOLS.map((tool, index) => (
                <li
                  key={tool.id}
                  data-hub-tool={tool.id}
                  className={`flex flex-col bg-graphite/90 p-5 ${
                    index === HUB_TOOLS.length - 1 ? "md:col-span-2" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-display text-sm tracking-wide text-white md:text-base">
                      {tool.name}
                    </h3>
                    <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap font-hud text-[11px] font-semibold uppercase tracking-wider text-emerald">
                      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald" />
                      Live beta
                    </span>
                  </div>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-white/70">{tool.line}</p>
                  <PrefetchSafeLink
                    href={tool.href}
                    className="mt-4 inline-flex min-h-11 items-center self-start rounded-sm font-hud text-xs font-semibold uppercase tracking-wider text-electric transition hover:text-white focus-ring"
                  >
                    Open {tool.name}
                    <span className="sr-only">
                      {tool.access === "account" ? " (sign-in required)" : " (no account needed)"}
                    </span>
                    <span aria-hidden className="ml-2 whitespace-nowrap text-white/70">
                      {tool.access === "account" ? "· Sign in" : "· Public"}
                    </span>
                  </PrefetchSafeLink>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="font-hud text-sm font-semibold uppercase tracking-[0.2em] text-electric">
              How information moves
            </h3>
            <ol className="relative mt-6 space-y-6 border-l border-white/10 pl-8">
              {DATA_JOURNEY.map((step, index) => (
                <li key={step.title} className="relative">
                  <span
                    aria-hidden
                    className={`absolute -left-[3.125rem] top-0 flex h-9 w-9 items-center justify-center rounded-full border font-display text-xs ${
                      index === DATA_JOURNEY.length - 1
                        ? "border-gold/60 bg-gold/15 text-gold"
                        : "border-electric/40 bg-carbon text-electric"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <p className="font-display text-sm tracking-wide text-white md:text-base">
                    {step.title}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-white/70">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="mt-12 rounded-xl border border-white/10 bg-black/20 p-5 md:p-6">
          <h3 className="font-hud text-sm font-semibold uppercase tracking-[0.2em] text-white">
            What the app connections mean
          </h3>
          <ul className="mt-4 grid gap-4 md:grid-cols-3">
            {LEGEND.map((item) => (
              <li key={item.tone} className="flex gap-3">
                <DataLinkDot tone={item.tone} className="mt-1.5" />
                <div>
                  <p className="font-hud text-sm font-semibold uppercase tracking-wider text-white">
                    {item.label}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-white/70">{item.body}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-5 border-t border-white/10 pt-4 text-sm leading-relaxed text-white/70">
            This page never shows an app as connected for you. After you sign in, Connected Apps
            shows each source&apos;s real status for your athlete — and nothing is shared without
            the athlete&apos;s or a guardian&apos;s consent.
          </p>
        </div>
      </div>
    </section>
  );
}
