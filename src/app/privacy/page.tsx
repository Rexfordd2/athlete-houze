import Link from "next/link";
import type { Metadata } from "next";
import { PageShell } from "@/components/athlete-houze/PageShell";

export const metadata: Metadata = {
  title: "Privacy | Athlete Houze",
  description:
    "Privacy notice placeholder pending counsel review. Not a legal compliance statement.",
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return (
    <PageShell
      label="Privacy"
      title="Privacy notice (placeholder)"
      subtitle="Counsel-authored policy text is pending. This page is product transparency — not a legal compliance claim."
    >
      <div className="mx-auto max-w-2xl space-y-6 text-sm leading-relaxed text-muted">
        <p className="text-white/90">
          Athlete Houze helps athletes organize proof, readiness, and recruiting momentum.
          We do not auto-send recruiting outreach. Demo and beta surfaces may use device-local
          session storage and operator-reviewed request queues.
        </p>
        <p>
          <strong className="text-white">Data uses (product summary):</strong> recruiting-board
          sessions, share-safe passport projections, support-team collaboration tokens, and
          privacy-conscious football analytics (no email/phone in analytics payloads).
        </p>
        <p>
          <strong className="text-white">Youth posture:</strong> self-attested under-13 users
          cannot create durable boards or share links in-product. Parent/guardian
          acknowledgment is required on youth paths. This is a product gate — not a COPPA
          determination.
        </p>
        <p>
          Formal Privacy Policy language, retention periods, and service-provider lists are
          tracked for counsel in{" "}
          <span className="text-white">docs/LEGAL_REVIEW_QUEUE.md</span> (operator document).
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
