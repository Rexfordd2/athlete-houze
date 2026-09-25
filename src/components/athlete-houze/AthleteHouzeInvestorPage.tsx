import { STATIC_INVESTOR_PROOF } from "@/lib/athlete-houze";
import { PageShell } from "./PageShell";
import { SafetyBanner } from "./SafetyBanner";
import { SectionHeader } from "./SectionHeader";

export function AthleteHouzeInvestorPage() {
  const proof = STATIC_INVESTOR_PROOF;

  return (
    <PageShell
      navAudience="investor"
      label="Investor Package"
      title="Investor Package"
      subtitle={`Honest proof narrative — ${proof.trustLine} ${proof.moatLine}`}
    >
      <div className="space-y-8">
        <SafetyBanner message="Static investor summary. No invented revenue, waitlist, or partner traction." />

        <section className="rounded-sm border border-white/10 bg-graphite/60 p-5">
          <SectionHeader title="Problem" description={proof.problem} />
        </section>
        <section className="rounded-sm border border-white/10 bg-graphite/60 p-5">
          <SectionHeader title="Family pain" description={proof.familyPain} />
        </section>
        <section className="rounded-sm border border-white/10 bg-graphite/60 p-5">
          <SectionHeader title="Solution" description={proof.solution} />
        </section>
        <section className="rounded-sm border border-white/10 bg-graphite/60 p-5">
          <SectionHeader title="Wedge" description={proof.wedge} />
        </section>
        <section className="rounded-sm border border-white/10 bg-graphite/60 p-5">
          <SectionHeader title="Why now" description={proof.whyNow} />
        </section>

        <section>
          <SectionHeader title="MVP modules" />
          <ul className="space-y-2 text-sm text-muted">
            {proof.mvpModules.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
        </section>

        <section>
          <SectionHeader title="Proof plan" />
          <ul className="space-y-2 text-sm text-muted">
            {proof.proofPlan.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
        </section>

        <section>
          <SectionHeader title="What is built (static shell)" />
          <ul className="space-y-2 text-sm text-muted">
            {proof.currentProof.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
        </section>

        <section>
          <SectionHeader title="Not yet proven" />
          <ul className="space-y-2 text-sm italic text-muted">
            {proof.notYetProven.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
        </section>

        <section>
          <SectionHeader title="Current limitations" />
          <ul className="space-y-2 text-sm text-muted">
            {proof.limitations.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
        </section>

        <section>
          <SectionHeader title="Next milestones" />
          <ul className="space-y-2 text-sm text-muted">
            {proof.nextMilestones.map((item) => (
              <li key={item}>• {item}</li>
            ))}
          </ul>
        </section>
      </div>
    </PageShell>
  );
}
