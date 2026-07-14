import Link from "next/link";
import type { Metadata } from "next";
import { PageShell } from "@/components/athlete-houze/PageShell";
import { BetaStatusNote } from "@/components/privacy/BetaStatusNote";
import {
  readLegalDocumentsStatus,
  toPublicLegalDocumentsView,
} from "@/lib/privacy/legal-documents";

export const metadata: Metadata = {
  title: "Privacy | Athlete Houze",
  description:
    "Privacy notice for Athlete Houze private beta. Placeholder text is pending legal review when document versions are not configured.",
  robots: { index: true, follow: true },
};

export const dynamic = "force-dynamic";

export default function PrivacyPage() {
  const view = toPublicLegalDocumentsView(readLegalDocumentsStatus());

  return (
    <PageShell
      label="Privacy · Private beta"
      title={
        view.pendingLegalReview
          ? "Privacy notice (pending legal review)"
          : `Privacy notice (version ${view.privacyVersion})`
      }
      subtitle={view.message}
    >
      <div className="mx-auto max-w-2xl space-y-6 text-sm leading-relaxed text-muted">
        <BetaStatusNote />

        {view.pendingLegalReview ? (
          <p className="rounded-sm border border-amber-500/30 bg-amber-500/10 p-3 text-amber-50">
            This page is a product transparency placeholder pending legal review. It is not
            final Privacy Policy text. Do not treat it as a compliance statement.
          </p>
        ) : (
          <p className="text-white/90">
            Operator-configured Privacy document version for this deployment:{" "}
            <span className="text-white">{view.privacyVersion}</span>. Body text below remains
            product summary until counsel-authored policy content replaces it. Version
            configuration is not a compliance claim.
          </p>
        )}

        <p className="text-white/90">
          Athlete Houze helps athletes organize proof, readiness, and recruiting momentum.
          We do not auto-send recruiting outreach. Demo and private beta surfaces may use
          device-local session storage and operator-reviewed request queues.
        </p>
        <p>
          <strong className="text-white">Data uses (product summary):</strong> recruiting-board
          sessions, share-safe passport projections, support-team collaboration tokens, and
          privacy-conscious football analytics (no email/phone in analytics payloads).
        </p>
        <p>
          <strong className="text-white">Youth posture:</strong> self-attested under-13 users
          cannot create durable boards or share links in-product. Parent/guardian
          acknowledgment is required on youth paths. Under-13 self-service remains unavailable
          unless counsel-approved handling is configured. This is a product gate — not a COPPA
          determination.
        </p>
        <p>
          Private athlete profile saving requires acknowledgement of the current Privacy and
          Terms versions. A changed document version requires renewed acknowledgement.
          Anonymous non-sensitive preview may remain available when private save is closed.
        </p>
        <div className="flex flex-wrap gap-4 font-hud text-[10px] uppercase tracking-wider">
          <Link href="/privacy/request" className="text-electric hover:underline">
            Deletion / export request
          </Link>
          <Link href="/terms" className="text-electric hover:underline">
            Terms
          </Link>
          <Link href="/" className="text-muted hover:text-gold">
            Home
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
