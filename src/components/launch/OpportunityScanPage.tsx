import { ProductChrome } from "@/components/athlete-houze/ProductChrome";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  GUIDED_BETA_LABEL,
  OPPORTUNITY_SCAN,
  PROOF_SPRINT,
  PROHIBITED_PROMISES,
} from "@/lib/launch";

const SCAN_OUTPUTS = [
  "A snapshot of the recruiting information you already have",
  "The most important proof gaps to address next",
  "A practical next-step direction you can discuss as a family",
] as const;

export function OpportunityScanPage() {
  return (
    <ProductChrome>
      <div className="mx-auto max-w-6xl space-y-8 overflow-x-hidden px-4 py-28 sm:px-6">
        <header className="space-y-5">
          <div className="flex flex-wrap gap-2 font-hud text-[10px] uppercase tracking-[0.2em]">
            <span className="rounded-sm border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-emerald-200">
              Free at-event entry
            </span>
            <span className="rounded-sm border border-gold/40 bg-gold/10 px-3 py-1 text-gold">
              {OPPORTUNITY_SCAN.durationMinutes} minutes
            </span>
            <span className="rounded-sm border border-white/20 px-3 py-1 text-white/80">
              {GUIDED_BETA_LABEL}
            </span>
          </div>
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Athlete Houze · {OPPORTUNITY_SCAN.name}
          </p>
          <h1 className="max-w-4xl font-display text-4xl leading-tight text-white md:text-6xl">
            Find the next useful recruiting action.
          </h1>
          <p className="max-w-3xl text-base leading-relaxed text-muted md:text-lg">
            Bring the information you already know. The scan organizes it into a quick opportunity
            snapshot and a clearer next step—without promising an outcome.
          </p>
          <div className="flex flex-wrap gap-3">
            <PrefetchSafeLink
              href={OPPORTUNITY_SCAN.startRoute}
              className="inline-flex min-h-11 items-center rounded-lg bg-gradient-to-r from-gold to-gold-dark px-6 py-3 font-hud text-xs uppercase tracking-wider text-carbon transition hover:shadow-[0_0_24px_rgba(201,169,98,0.4)] focus-ring"
            >
              Start the free scan
            </PrefetchSafeLink>
            <PrefetchSafeLink
              href={PROOF_SPRINT.route}
              className="inline-flex min-h-11 items-center rounded-lg border border-white/20 px-6 py-3 font-hud text-xs uppercase tracking-wider text-white transition hover:border-gold/40 hover:text-gold focus-ring"
            >
              See the {PROOF_SPRINT.priceLabel} sprint
            </PrefetchSafeLink>
          </div>
        </header>

        <div className="grid gap-5 md:grid-cols-2">
          <GlassPanel className="space-y-4 p-6">
            <h2 className="font-display text-2xl text-white">What the scan gives you</h2>
            <ul className="space-y-3 text-sm text-white/90">
              {SCAN_OUTPUTS.map((item) => (
                <li key={item} className="border-t border-white/10 pt-3 first:border-t-0 first:pt-0">
                  {item}
                </li>
              ))}
            </ul>
          </GlassPanel>

          <GlassPanel className="space-y-4 border border-electric/25 bg-electric/5 p-6">
            <h2 className="font-display text-2xl text-white">Current guided-beta boundary</h2>
            <p className="text-sm leading-relaxed text-muted">
              The self-serve scan currently uses football recruiting inputs. Other sports may be
              reviewed manually only when capacity is confirmed. The scan is not a scholarship,
              roster, coach-contact, NIL, performance, or income service.
            </p>
            <p className="text-xs text-white/70">
              The free scan is session-based. Persistent records are created only inside an eligible
              paid sprint with the required athlete or guardian account controls.
            </p>
          </GlassPanel>
        </div>

        <GlassPanel className="space-y-4 border border-gold/25 bg-gold/5 p-6">
          <p className="font-hud text-[10px] uppercase tracking-[0.2em] text-gold">Optional next step</p>
          <h2 className="font-display text-3xl text-white">Want the proof work completed with you?</h2>
          <p className="max-w-3xl text-sm leading-relaxed text-muted">
            The {PROOF_SPRINT.name} turns the scan into a private Athlete Graph, manually checked
            FitMap, and a focused 14-day plan delivered within 72 hours of completed intake and
            confirmed payment.
          </p>
          <PrefetchSafeLink
            href={PROOF_SPRINT.route}
            className="inline-flex min-h-11 items-center rounded-lg border border-gold/40 bg-gold/10 px-6 py-3 font-hud text-xs uppercase tracking-wider text-gold transition hover:bg-gold/15 focus-ring"
          >
            Review the founding sprint
          </PrefetchSafeLink>
          <p className="text-xs text-white/60">
            No promise of {PROHIBITED_PROMISES.map((item) => item.toLowerCase()).join(", ")}.
          </p>
        </GlassPanel>
      </div>
    </ProductChrome>
  );
}

