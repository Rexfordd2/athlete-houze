import Link from "next/link";
import type { Metadata } from "next";
import { PageShell } from "@/components/athlete-houze/PageShell";
import { BetaStatusNote } from "@/components/privacy/BetaStatusNote";

export const metadata: Metadata = {
  title: "Privacy | Athlete Houze",
  description: "Athlete Houze private beta privacy notice.",
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return (
    <PageShell
      label="Privacy · Private beta"
      title="Privacy notice"
      subtitle="Effective August 10, 2026. This notice describes Athlete Houze's current private-beta data practices."
    >
      <div className="mx-auto max-w-2xl space-y-6 text-sm leading-relaxed text-muted">
        <BetaStatusNote />

        <p className="rounded-sm border border-gold/30 bg-gold/5 px-4 py-3 text-gold-light" role="status">
          Pending legal review. Private youth onboarding and durable athlete-data features remain
          fail-closed until approved document versions are configured.
        </p>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">Eligibility and youth participation</h2>
          <p>
            Athlete Houze is not available for self-service use by children under 13.
            Athletes ages 13–17 may participate only with a parent or legal guardian.
            Guardian acknowledgement is required before youth profile saving or sharing is enabled.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">Information we collect</h2>
          <p>
            We may collect account identifiers, role and age-band selections, athlete profile
            details, recruiting-board sessions, opportunity selections, passport materials,
            support-team relationships, feedback, and privacy or support requests. We also
            collect limited device, security, and product telemetry needed to operate the beta.
          </p>
          <p>
            Do not upload medical records, government identifiers, payment-card data, or
            unrelated sensitive information.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">How information is used</h2>
          <p>
            We use information to provide private-beta tools, save permitted account state,
            organize recruiting opportunities, generate human-reviewed drafts and projections,
            secure the service, respond to requests, and improve reliability.
          </p>
          <p>
            Athlete Houze does not sell personal information or use athlete data for
            cross-context behavioral advertising. We do not auto-send recruiting outreach,
            make recruiting decisions, or guarantee scholarships, roster spots, NIL deals, or
            other outcomes.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">Sharing and connected products</h2>
          <p>
            We share information with service providers that host, secure, and support the
            product, and with coaches, guardians, or support-team members only through the
            access relationships and capability links an authorized user creates.
          </p>
          <p>
            Real-athlete reporting from Vanta or NIL Roster remains disabled unless a future
            athlete-specific identity-linking and consent flow is expressly enabled. Synthetic
            integration tests are kept separate from athlete records. Anyone holding an active
            share or invitation link may be able to access the linked material until it expires
            or is revoked.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">Retention, security, and requests</h2>
          <p>
            We retain beta information while needed to provide the service, protect users,
            meet legal obligations, and resolve disputes. We use access controls and reasonable
            safeguards, but no system is completely secure.
          </p>
          <p>
            You may request access, correction, export, or deletion through the operator-reviewed
            request form. We may verify identity and authority before acting. Requests do not
            automatically delete or export data.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl text-white">Schools, changes, and contact</h2>
          <p>
            Schools and programs should use Athlete Houze with the permissions and agreements
            required for student records. We may update this notice as the beta changes and
            will post a new effective date for material changes.
          </p>
          <p>
            Privacy questions may be sent to{" "}
            <a className="text-electric hover:underline" href="mailto:monstermasteryfb@gmail.com">
              monstermasteryfb@gmail.com
            </a>.
          </p>
        </section>

        <div className="flex flex-wrap gap-4 font-hud text-[10px] uppercase tracking-wider">
          <Link href="/privacy/request" className="text-electric hover:underline">
            Deletion / export request
          </Link>
          <Link href="/terms" className="text-electric hover:underline">Terms</Link>
          <Link href="/" className="text-muted hover:text-gold">Home</Link>
        </div>
      </div>
    </PageShell>
  );
}
