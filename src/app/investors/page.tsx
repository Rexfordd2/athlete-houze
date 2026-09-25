import type { Metadata } from "next";
import { InvestorPresentation } from "@/components/investor/InvestorPresentation";
import { PageShell } from "@/components/athlete-houze/PageShell";
import { SafetyBanner } from "@/components/athlete-houze/SafetyBanner";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Investors | Athlete Houze",
  description:
    "Evidence-controlled investor presentation: AI Growth Staff thesis, football wedge, and proof labels without invented traction.",
  robots: { index: false, follow: false },
};

export default function InvestorsRoute() {
  return (
    <PageShell
      navAudience="investor"
      label="Investors"
      title="Investor Presentation"
      subtitle="Evidence-controlled narrative — Momentum, not magic. The moat is the Athlete Graph."
      compactHeader
    >
      <div className="mb-6 space-y-4">
        <SafetyBanner message="No invented revenue, waitlist, or partner traction. Live product · Verified internal build evidence · Still validating. Traction metrics remain not yet proven." />
        <p className="text-sm text-muted">
          Keyboard: arrow keys or J/K for presentation navigation · F presentation mode · P print
          mode · Esc exit. Mobile scroll layout supported.
        </p>
      </div>
      <InvestorPresentation />
    </PageShell>
  );
}
