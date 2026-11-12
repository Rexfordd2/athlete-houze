import { ProductChrome } from "@/components/athlete-houze/ProductChrome";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  COMPLIMENTARY_TEAM_ACCESS,
  CONSULTING,
  GUIDED_BETA_LABEL,
  OPPORTUNITY_SCAN,
  PRICE_TEST_GATE,
  PROOF_SPRINT,
  PROHIBITED_PROMISES,
} from "@/lib/launch";

interface ProofSprintPageProps {
  reservationHref: string | null;
  complimentaryHref: string | null;
}

const DELIVERY_STEPS = [
  [
    "01",
    "Consultation and payment in person",
    "Reserve a consultation. At the appointment we confirm age and, for a minor, the parent or guardian. Payment is collected in person by cash or an in-person card reader, then recorded by Athlete Houze. Nothing is charged online.",
  ],
  [
    "02",
    "Intake, consent, and human quality check",
    "The 72-hour clock starts when intake and consent are complete, payment is recorded, and an operator accepts the case into available capacity — whichever happens last. An operator checks the FitMap, shortlist, proof gaps, and family-facing language before anything is labeled manually checked.",
  ],
  [
    "03",
    "Receive and review",
    "The family receives the six deliverables and a 20-minute review within the delivery window. The review is scheduled with a person, never faked.",
  ],
] as const;

export function ProofSprintPage({ reservationHref, complimentaryHref }: ProofSprintPageProps) {
  return (
    <ProductChrome>
      <div className="mx-auto max-w-6xl space-y-8 overflow-x-hidden px-4 py-28 sm:px-6">
        <header className="space-y-5">
          <div className="flex flex-wrap gap-2 font-hud text-[10px] uppercase tracking-[0.2em]">
            <span className="rounded-sm border border-gold/40 bg-gold/10 px-3 py-1 text-gold">
              {PROOF_SPRINT.priceLabel}
            </span>
            <span className="rounded-sm border border-electric/40 bg-electric/10 px-3 py-1 text-electric">
              Delivered within {PROOF_SPRINT.deliveryHours} hours after acceptance
            </span>
            <span className="rounded-sm border border-white/20 px-3 py-1 text-white/80">
              {GUIDED_BETA_LABEL}
            </span>
          </div>
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Athlete Houze · Guided football service
          </p>
          <h1 className="max-w-4xl font-display text-4xl leading-tight text-white md:text-6xl">
            {PROOF_SPRINT.name}
          </h1>
          <p className="max-w-3xl text-base leading-relaxed text-muted md:text-lg">
            A partially manual guided service, available now. It is separate from the free Athlete
            Houze app and does not promise results. The free Opportunity Scan
            does not start this sprint. The price is {PROOF_SPRINT.priceLabel}, paid at your consultation — this
            website never takes a card or sends a payment link. Additional consulting is{" "}
            {CONSULTING.priceLabel} and is not part of the included 20-minute review.
          </p>
          <div className="flex flex-wrap gap-3" data-proof-sprint-checkout="manual">
            {reservationHref ? (
              <a
                href={reservationHref}
                className="inline-flex min-h-11 items-center rounded-lg bg-gradient-to-r from-gold to-gold-dark px-6 py-3 font-hud text-xs uppercase tracking-wider text-carbon transition hover:shadow-[0_0_24px_rgba(201,169,98,0.4)] focus-ring"
              >
                Reserve an in-person consultation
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
            The current sprint is unavailable for athletes under 13. This page does not collect
            payment. A new free scan does not create a case.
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
          <h2 className="font-display text-2xl text-white">Approved team cohorts</h2>
          <p className="max-w-3xl text-sm leading-relaxed text-muted">
            Teams already approved for the first cohort can request a{" "}
            {COMPLIMENTARY_TEAM_ACCESS.label.toLowerCase()}. It includes the same six deliverables,
            no payment is collected, and it stays separate from a paid reservation. The price
            stays {PROOF_SPRINT.priceLabel} until at least {PRICE_TEST_GATE.minimumPaidAthletes}{" "}
            paid athletes, a refund rate below 7%, and 100% on-time delivery are on record.
          </p>
          {complimentaryHref ? (
            <a
              href={complimentaryHref}
              className="inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-white/70 hover:text-gold focus-ring"
            >
              Request an approved team case
            </a>
          ) : null}
        </GlassPanel>
      </div>
    </ProductChrome>
  );
}
