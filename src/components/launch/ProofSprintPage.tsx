import { ProductChrome } from "@/components/athlete-houze/ProductChrome";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  COMPLIMENTARY_TEAM_ACCESS,
  GUIDED_BETA_LABEL,
  OPPORTUNITY_SCAN,
  PRICE_TEST_GATE,
  PROOF_SPRINT,
  PROHIBITED_PROMISES,
} from "@/lib/launch";

interface ProofSprintPageProps {
  checkoutHref: string | null;
  reservationHref: string | null;
  complimentaryHref: string | null;
}

const DELIVERY_STEPS = [
  ["01", "Complete intake and consent", COMPLIMENTARY_TEAM_ACCESS.clockTrigger],
  ["02", "Human quality check", "A guided-beta operator reviews the FitMap, shortlist, proof gaps, and family-facing language. Drafts are not labeled manually checked until that approval."],
  ["03", "Receive and review", "The family receives the sprint package and a 20-minute review within the delivery window. Scheduling is requested, never faked."],
] as const;

export function ProofSprintPage({
  checkoutHref,
  reservationHref,
  complimentaryHref,
}: ProofSprintPageProps) {
  const primaryHref = complimentaryHref ?? reservationHref;
  const primaryLabel = complimentaryHref
    ? "Request a complimentary team case"
    : "Request a founding slot";

  return (
    <ProductChrome>
      <div className="mx-auto max-w-6xl space-y-8 overflow-x-hidden px-4 py-28 sm:px-6">
        <header className="space-y-5">
          <div className="flex flex-wrap gap-2 font-hud text-[10px] uppercase tracking-[0.2em]">
            <span className="rounded-sm border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-emerald-200">
              {COMPLIMENTARY_TEAM_ACCESS.label}
            </span>
            <span className="rounded-sm border border-electric/40 bg-electric/10 px-3 py-1 text-electric">
              Delivered within {PROOF_SPRINT.deliveryHours} hours after acceptance
            </span>
            <span className="rounded-sm border border-white/20 px-3 py-1 text-white/80">
              {GUIDED_BETA_LABEL}
            </span>
          </div>
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Athlete Houze · First-team cohort
          </p>
          <h1 className="max-w-4xl font-display text-4xl leading-tight text-white md:text-6xl">
            {PROOF_SPRINT.name}
          </h1>
          <p className="max-w-3xl text-base leading-relaxed text-muted md:text-lg">
            A focused, partially manual sprint that turns recruiting information into checked proof,
            a practical shortlist, and the next 14 days of action. It is not an automated recruiting
            service and does not promise results. The founder’s current team and
            participating parents use the complimentary access path. Payment does not block saving
            or deliverables for that approved cohort.
          </p>
          <div className="flex flex-wrap gap-3">
            {primaryHref ? (
              <a
                href={primaryHref}
                className="inline-flex min-h-11 items-center rounded-lg bg-gradient-to-r from-gold to-gold-dark px-6 py-3 font-hud text-xs uppercase tracking-wider text-carbon transition hover:shadow-[0_0_24px_rgba(201,169,98,0.4)] focus-ring"
                data-proof-sprint-checkout={checkoutHref ? "hosted" : "manual"}
              >
                {primaryLabel}
              </a>
            ) : (
              <span className="inline-flex min-h-11 items-center rounded-lg border border-orange-500/40 bg-orange-500/10 px-6 py-3 font-hud text-xs uppercase tracking-wider text-orange-100">
                Reservations temporarily unavailable
              </span>
            )}
            <PrefetchSafeLink
              href={OPPORTUNITY_SCAN.route}
              className="inline-flex min-h-11 items-center rounded-lg border border-white/20 px-6 py-3 font-hud text-xs uppercase tracking-wider text-white transition hover:border-gold/40 hover:text-gold focus-ring"
            >
              Start with the free scan
            </PrefetchSafeLink>
          </div>
          <p className="max-w-3xl text-xs leading-relaxed text-white/65">
            For athletes ages 13–17, a parent or legal guardian must initiate and participate.
            The current sprint is unavailable for athletes under 13. Hosted checkout stays off for
            this release. The {PROOF_SPRINT.priceLabel} commercial offer remains available later
            and is not the first-team onboarding path.
          </p>
        </header>

        <GlassPanel className="space-y-5 p-6">
          <div>
            <p className="font-hud text-[10px] uppercase tracking-[0.2em] text-gold">Included</p>
            <h2 className="mt-2 font-display text-3xl text-white">One complete proof package</h2>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {PROOF_SPRINT.deliverables.map((item) => (
              <div key={item} className="rounded-sm border border-white/10 bg-black/20 p-4 text-sm text-white/90">
                {item}
              </div>
            ))}
          </div>
        </GlassPanel>

        <div className="grid gap-5 md:grid-cols-3">
          {DELIVERY_STEPS.map(([number, title, summary]) => (
            <GlassPanel key={number} className="space-y-3 p-5">
              <p className="font-hud text-xs text-gold">{number}</p>
              <h2 className="font-display text-xl text-white">{title}</h2>
              <p className="text-sm leading-relaxed text-muted">{summary}</p>
            </GlassPanel>
          ))}
        </div>

        <GlassPanel className="space-y-4 border border-orange-500/30 bg-orange-500/5 p-6">
          <h2 className="font-display text-2xl text-white">Clear boundary: no outcome promises</h2>
          <p className="text-sm leading-relaxed text-muted">
            Athlete Houze provides organization, research assistance, proof preparation, and a
            reviewed action plan. The sprint does not promise or guarantee any of the following:
          </p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {PROHIBITED_PROMISES.map((item) => (
              <li key={item} className="rounded-sm border border-orange-500/30 bg-black/20 px-3 py-2 text-sm text-orange-100">
                {item}
              </li>
            ))}
          </ul>
        </GlassPanel>

        <GlassPanel className="space-y-4 p-6">
          <h2 className="font-display text-2xl text-white">Future commercial offer</h2>
          <p className="max-w-3xl text-sm leading-relaxed text-muted">
            The later paid price remains {PROOF_SPRINT.priceLabel}. Athlete Houze will test $199
            only after at least {PRICE_TEST_GATE.minimumPaidAthletes} paid athletes, a refund rate
            below 7%, and 100% on-time delivery. That commercial path is preserved separately and
            is not required for the approved first-team cohort.
          </p>
          {checkoutHref ? (
            <a href={checkoutHref} className="inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-gold">
              Open hosted checkout
            </a>
          ) : reservationHref && complimentaryHref ? (
            <a href={reservationHref} className="inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-white/70 hover:text-gold">
              Request the future paid slot instead
            </a>
          ) : null}
        </GlassPanel>
      </div>
    </ProductChrome>
  );
}
