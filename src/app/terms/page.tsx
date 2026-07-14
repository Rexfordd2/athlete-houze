import Link from "next/link";
import type { Metadata } from "next";
import { PageShell } from "@/components/athlete-houze/PageShell";

export const metadata: Metadata = {
  title: "Terms | Athlete Houze",
  description:
    "Terms of use placeholder pending counsel review. Not a legal compliance statement.",
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  return (
    <PageShell
      label="Terms"
      title="Terms of use (placeholder)"
      subtitle="Counsel-authored Terms are pending. Product rules below are operational — not a legal agreement."
    >
      <div className="mx-auto max-w-2xl space-y-6 text-sm leading-relaxed text-muted">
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
