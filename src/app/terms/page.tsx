import Link from "next/link";
import type { Metadata } from "next";
import { PageShell } from "@/components/athlete-houze/PageShell";
import { BetaStatusNote } from "@/components/privacy/BetaStatusNote";
import {
  readLegalDocumentsStatus,
  toPublicLegalDocumentsView,
} from "@/lib/privacy/legal-documents";

export const metadata: Metadata = {
  title: "Terms | Athlete Houze",
  description:
    "Terms of use for Athlete Houze private beta. Placeholder text is pending legal review when document versions are not configured.",
  robots: { index: true, follow: true },
};

export const dynamic = "force-dynamic";

export default function TermsPage() {
  const view = toPublicLegalDocumentsView(readLegalDocumentsStatus());

  return (
    <PageShell
      label="Terms · Private beta"
      title={
        view.pendingLegalReview
          ? "Terms of use (pending legal review)"
          : `Terms of use (version ${view.termsVersion})`
      }
      subtitle={view.message}
    >
      <div className="mx-auto max-w-2xl space-y-6 text-sm leading-relaxed text-muted">
        <BetaStatusNote />

        {view.pendingLegalReview ? (
          <p className="rounded-sm border border-amber-500/30 bg-amber-500/10 p-3 text-amber-50">
            This page is pending legal review and is not a final Terms of Service. Operational
            product rules below are transparency for the private beta — not a claim of legal
            compliance.
          </p>
        ) : (
          <p className="text-white/90">
            Operator-configured Terms document version for this deployment:{" "}
            <span className="text-white">{view.termsVersion}</span>. Body text below remains
            product summary until counsel-authored Terms replace it. Version configuration is
            not a compliance claim.
          </p>
        )}

        <p className="text-white/90">
          Athlete Houze provides organization, readiness documentation, and draft outreach for
          human review. It does not guarantee scholarships, offers, NIL deals, or recruiting
          outcomes. It does not provide medical, legal, or NCAA compliance advice.
        </p>
        <p>
          Demo environments may use fictional athletes and labeled sample data. Do not treat
          demo metrics as live production traction.
        </p>
        <p>
          Capability links (passport share, invites, recruiting session IDs) grant access to
          whoever holds the link until revoked or expired.
        </p>
        <p>
          Saving a private athlete profile in production requires acknowledgement of the
          current Terms and Privacy versions configured for this deployment.
        </p>
        <div className="flex flex-wrap gap-4 font-hud text-[10px] uppercase tracking-wider">
          <Link href="/privacy" className="text-electric hover:underline">
            Privacy
          </Link>
          <Link href="/privacy/request" className="text-electric hover:underline">
            Data requests
          </Link>
          <Link href="/" className="text-muted hover:text-gold">
            Home
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
