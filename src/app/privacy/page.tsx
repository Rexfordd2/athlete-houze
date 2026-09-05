import Link from "next/link";
import type { Metadata } from "next";
import { PageShell } from "@/components/athlete-houze/PageShell";
import { BetaStatusNote } from "@/components/privacy/BetaStatusNote";
import { CanonicalLegalBody } from "@/components/privacy/CanonicalLegalBody";
import { CANONICAL_PRIVACY_POLICY_BODY } from "@/legal/canonical-bodies.generated";
import { assertCanonicalLegalBodies } from "@/lib/privacy/assert-canonical-legal-bodies";

export const metadata: Metadata = {
  title: "Privacy Policy | Athlete Houze",
  description: "Athlete Houze Privacy Policy.",
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  assertCanonicalLegalBodies();
  return (
    <PageShell
      label="Privacy · Operator-approved policy"
      title="Privacy Policy"
      subtitle="Version privacy-2026-09-05. Effective September 5, 2026."
    >
      <div className="mx-auto max-w-2xl space-y-6">
        <BetaStatusNote />
        <CanonicalLegalBody body={CANONICAL_PRIVACY_POLICY_BODY} />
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
