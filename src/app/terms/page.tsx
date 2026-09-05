import Link from "next/link";
import type { Metadata } from "next";
import { PageShell } from "@/components/athlete-houze/PageShell";
import { BetaStatusNote } from "@/components/privacy/BetaStatusNote";

export const metadata: Metadata = {
  title: "Terms | Athlete Houze",
  description: "Athlete Houze private beta terms of use.",
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  return (
    <PageShell
      label="Terms · Private beta"
      title="Terms of use"
      subtitle="Effective August 10, 2026. By creating an account or using Athlete Houze, you agree to these private-beta terms."
    >
      <div className="mx-auto max-w-2xl space-y-6 text-sm leading-relaxed text-muted">
        <BetaStatusNote />

        <p className="rounded-sm border border-gold/30 bg-gold/5 px-4 py-3 text-gold-light" role="status">
          Pending legal review. Private youth onboarding and durable athlete-data features remain
          fail-closed until approved document versions are configured.
        </p>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">Eligibility and guardian role</h2>
          <p>
            You must be at least 13 to use Athlete Houze. If you are 13–17, a parent
            or legal guardian must review and accept these terms and supervise participation.
            Athlete Houze is not available for self-service use by children under 13.
          </p>
          <p>
            Coaches, guardians, and program staff must have authority to submit athlete
            information, create support relationships, or share athlete materials.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">Private beta</h2>
          <p>
            Athlete Houze is a changing private beta. Features, limits, integrations,
            storage, and availability may change, pause, or be removed. Some preview tools
            use session-only or sample data. Durable private profile saving and sharing remain
            gated until the current notices and required acknowledgements are configured.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">Your content and acceptable use</h2>
          <p>
            You keep ownership of content you submit. You grant Athlete Houze a limited
            license to host, process, reproduce, and display that content only as needed to
            provide, secure, and improve the service.
          </p>
          <p>
            Submit only information you have the right and permission to use. Do not misuse
            athlete data, impersonate others, attempt unauthorized access, scrape restricted
            areas, upload unlawful material, or use the service to harass or deceive.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">Human review and no guarantees</h2>
          <p>
            Recruiting drafts, projections, readiness signals, analytics, and AI-assisted
            output may be incomplete or wrong and require human review. Athlete Houze does not
            auto-send recruiting outreach and does not provide medical, legal, tax, NCAA,
            eligibility, or financial advice.
          </p>
          <p>
            We do not guarantee scholarships, offers, roster positions, performance gains,
            NIL deals, or recruiting outcomes. Real-athlete cross-app reporting remains
            disabled unless a future athlete-specific consent flow is enabled.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">Accounts, links, and suspension</h2>
          <p>
            Keep account credentials and capability links secure. Anyone holding an active
            share, invite, or collaboration link may access the linked material until it
            expires or is revoked. Tell us promptly if access may be compromised.
          </p>
          <p>
            We may suspend or end access to protect athletes, other users, the service, or
            legal obligations, including for misuse or security risk.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">Disclaimers and liability</h2>
          <p>
            To the maximum extent permitted by law, the beta is provided as available and
            without warranties. Nothing here limits rights that cannot lawfully be limited.
          </p>
          <p>
            To the maximum extent permitted by law, Athlete Houze&apos;s aggregate liability for
            claims related to the service is limited to the greater of $100 or the amount you
            paid Athlete Houze in the six months before the event giving rise to the claim.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">Changes and contact</h2>
          <p>
            We may update these terms as the beta changes. Material changes apply prospectively
            after notice. Questions or legal notices may be sent to{" "}
            <a className="text-electric underline underline-offset-2" href="mailto:monstermasteryfb@gmail.com">
              monstermasteryfb@gmail.com
            </a>.
          </p>
        </section>

        <div className="flex flex-wrap gap-4 font-hud text-[10px] uppercase tracking-wider">
          <Link href="/privacy" className="text-electric hover:underline">Privacy</Link>
          <Link href="/privacy/request" className="text-electric hover:underline">Data requests</Link>
          <Link href="/" className="text-muted hover:text-gold">Home</Link>
        </div>
      </div>
    </PageShell>
  );
}
