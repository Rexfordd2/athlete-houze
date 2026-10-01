import Link from "next/link";
import type { Metadata } from "next";
import { PageShell } from "@/components/athlete-houze/PageShell";
import { BetaStatusNote } from "@/components/privacy/BetaStatusNote";
import { CanonicalLegalBody } from "@/components/privacy/CanonicalLegalBody";
import { CANONICAL_TERMS_OF_USE_BODY } from "@/legal/canonical-bodies.generated";
import { assertCanonicalLegalBodies } from "@/lib/privacy/assert-canonical-legal-bodies";

export const metadata: Metadata = {
  title: "Terms of Use | Athlete Houze",
  description: "Athlete Houze Terms of Use.",
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  assertCanonicalLegalBodies();
  return (
    <PageShell
      label="Terms · Operator-approved policy"
      title="Terms of Use"
      subtitle="Version terms-2026-09-05. Effective September 5, 2026."
    >
      <div className="mx-auto max-w-2xl space-y-6">
        <BetaStatusNote />
        <CanonicalLegalBody body={CANONICAL_TERMS_OF_USE_BODY} />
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
