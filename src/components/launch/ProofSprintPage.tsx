import { ProductChrome } from "@/components/athlete-houze/ProductChrome";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  COMPLIMENTARY_TEAM_ACCESS,
  CONSULTING,
  FREE_ATHLETE_ACCESS,
  GUIDED_BETA_LABEL,
  OPPORTUNITY_SCAN,
  PRICE_TEST_GATE,
  PROOF_SPRINT,
  PROOF_SPRINT_PREMIUM_TRIAL,
  PROHIBITED_PROMISES,
} from "@/lib/launch";

interface ProofSprintPageProps {
  reservationHref: string | null;
  complimentaryHref: string | null;
}

const DELIVERY_STEPS = [
  ["01", "Review intake and consent", "Complete private intake and required guardian consent. The operator confirms capacity before accepting the case."],
  ["02", "Human quality check", "A guided-beta operator reviews each FitMap, shortlist, proof gap, and family-facing deliverable. Drafts are not represented as verified."],
  ["03", "Deliver and review", "The 72-hour delivery window begins on operator acceptance after required intake and consent. A 20-minute review is included."],
] as const;

export function ProofSprintPage({
  reservationHref,
  complimentaryHref,
}: ProofSprintPageProps) {
  return (
    <ProductChrome>
      <div className="mx-auto max-w-6xl space-y-8 overflow-x-hidden px-4 py-28 sm:px-6">
        <header className="space-y-5">
          <div className="flex flex-wrap gap-2 font-hud text-[10px] uppercase tracking-[0.2em]">
            <span className="rounded-sm border border-gold/40 bg-gold/10 px-3 py-1 text-gold">
              {PROOF_SPRINT.priceLabel} · {GUIDED_BETA_LABEL}
            </span>
            <span className="rounded-sm border border-white/20 px-3 py-1 text-white/80">
              In-person transactions only
            </span>
          </div>
          <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
            Athlete Houze · Guided athlete development
          </p>
          <h1 className="max-w-4xl font-display text-4xl leading-tight text-white md:text-6xl">
            You have already started the journey. We help you see what comes next.
          </h1>
          <p className="max-w-3xl text-base leading-relaxed text-muted md:text-lg">
            The {PROOF_SPRINT.name} builds on the work your family has already done.
            We review existing evidence, identify overlooked steps, and give you a practical
            plan. This is a partially manual, human-checked service, not a recruiting guarantee.
          </p>
          <div className="flex flex-wrap gap-3">
            {reservationHref ? (
              <a
                href={reservationHref}
                className="inline-flex min-h-11 items-center rounded-lg bg-gradient-to-r from-gold to-gold-dark px-6 py-3 font-hud text-xs uppercase tracking-wider text-carbon transition hover:shadow-[0_0_24px_rgba(201,169,98,0.4)] focus-ring"
                data-proof-sprint-checkout="in-person"
              >
                Arrange an in-person Proof Sprint conversation
              </a>
            ) : (
              <span className="inline-flex min-h-11 items-center rounded-lg border border-orange-500/40 bg-orange-500/10 px-6 py-3 font-hud text-xs uppercase tracking-wider text-orange-100">
                In-person booking temporarily unavailable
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
            Athlete Houze entry and public GameSpeed are free
            {FREE_ATHLETE_ACCESS.purchaseRequired ? "." : " — no Proof Sprint purchase required."}
            For ages 13–17, a parent or legal guardian must initiate and participate.
            The current sprint is unavailable for children under 13. Payment is arranged
            in person, not through an online checkout on this page.
          </p>
        </header>

        <GlassPanel className="space-y-5 p-6">
          <div>
            <p className="font-hud text-[10px] uppercase tracking-[0.2em] text-gold">Included in the $150 Proof Sprint</p>
            <h2 className="mt-2 font-display text-3xl text-white">One complete athlete proof package</h2>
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

        <GlassPanel className="space-y-4 p-6">
          <h2 className="font-display text-2xl text-white">
            {PROOF_SPRINT_PREMIUM_TRIAL.durationDays}-day premium companion access
          </h2>
          <p className="text-sm leading-relaxed text-muted">
            The proposed Proof Sprint package includes premium Athlete Houze Intelligence and
            trial access to Vanta and NIL Roster after those accounts and permissions are
            independently verified. Cross-app trial provisioning is still being validated;
            it is not yet available as a guaranteed live benefit. The trial clock must not
            start until the verified access is activated, and there is no automatic renewal.
            Free Athlete Houze entry and public GameSpeed remain available afterward.
          </p>
          <p className="text-sm leading-relaxed text-muted">
            Additional individual consulting is {CONSULTING.priceLabel}, arranged separately.
            The Proof Sprint already includes its own 20-minute review.
          </p>
        </GlassPanel>

        <GlassPanel className="space-y-4 border border-orange-500/30 bg-orange-500/5 p-6">
          <h2 className="font-display text-2xl text-white">Clear boundary: no outcome promises</h2>
          <p className="text-sm leading-relaxed text-muted">
            Athlete Houze provides organization, research assistance, proof preparation, and
            a reviewed action plan. No scholarship, coach response, roster place, NIL deal,
            improvement, or income outcome is guaranteed.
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
          <h2 className="font-display text-2xl text-white">Existing founding-team access</h2>
          <p className="text-sm leading-relaxed text-muted">
            The founder&apos;s approved first-team cohort retains {COMPLIMENTARY_TEAM_ACCESS.label.toLowerCase()} access;
            saving a free Opportunity Scan does not make someone eligible for a complimentary
            Proof Sprint. The separate in-person paid price is {PROOF_SPRINT.priceLabel}.
            A future price test is considered only after {PRICE_TEST_GATE.minimumPaidAthletes} paid athletes
            and the documented refund and on-time delivery gates.
          </p>
          {complimentaryHref ? (
            <a href={complimentaryHref} className="inline-flex min-h-11 items-center font-hud text-xs uppercase tracking-wider text-white/70 hover:text-gold">
              Existing approved team: request your complimentary case
            </a>
          ) : null}
        </GlassPanel>
      </div>
    </ProductChrome>
  );
}
