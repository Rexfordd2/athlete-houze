import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import {
  AUDIENCES,
  FIRST_PARTY_APPS,
  HOME_SECTION_IDS,
  TRUST_PRINCIPLES,
  formatNameList,
} from "@/lib/athlete-houze/ecosystem-home";

export function AboutSection() {
  return (
    <section
      id={HOME_SECTION_IDS.about}
      aria-labelledby="about-heading"
      className="scroll-mt-24 border-t border-white/10 bg-graphite/20 py-16 md:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div>
            <p className="font-hud text-xs font-semibold uppercase tracking-[0.25em] text-gold">
              About Athlete Houze
            </p>
            <h2
              id="about-heading"
              className="mt-3 font-display text-2xl leading-tight text-white text-balance md:text-3xl"
            >
              Built around the athlete — and everyone who supports them.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-white/75">
              Athlete Houze is founder-built and operated by Rexford Demazeliere II in California.
              It is the hub of a family of first-party applications —{" "}
              {formatNameList(FIRST_PARTY_APPS.map((app) => app.name))} — designed so an
              athlete&apos;s development, learning, and opportunity work no longer lives in
              disconnected places.
            </p>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 font-hud text-xs font-semibold uppercase tracking-wider">
              <PrefetchSafeLink
                href="/privacy"
                className="inline-flex min-h-11 items-center rounded-sm text-electric transition hover:text-white focus-ring"
              >
                Privacy policy
              </PrefetchSafeLink>
              <PrefetchSafeLink
                href="/terms"
                className="inline-flex min-h-11 items-center rounded-sm text-electric transition hover:text-white focus-ring"
              >
                Terms of use
              </PrefetchSafeLink>
            </div>
          </div>

          <div>
            <h3 className="font-hud text-sm font-semibold uppercase tracking-[0.2em] text-electric">
              Who it serves
            </h3>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {AUDIENCES.map((audience) => (
                <li
                  key={audience.title}
                  className="rounded-xl border border-white/10 bg-black/20 p-5"
                >
                  <p className="font-display text-sm tracking-wide text-white">{audience.title}</p>
                  <p className="mt-2 text-sm leading-relaxed text-white/70">{audience.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <h3 className="mt-14 font-hud text-sm font-semibold uppercase tracking-[0.2em] text-electric">
          How we work
        </h3>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_PRINCIPLES.map((principle) => (
            <li
              key={principle.title}
              className="rounded-xl border border-gold/15 bg-graphite/50 p-5"
            >
              <p className="font-display text-sm tracking-wide text-gold">{principle.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-white/70">{principle.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
