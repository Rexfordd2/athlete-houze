import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { EcosystemHandoffCard } from "@/components/ecosystem-handoff/EcosystemHandoffCard";
import { getOptionalAuthenticatedIdentity } from "@/lib/auth/identity";
import { buildPreviewAcceptanceHandoffs } from "@/lib/ecosystem-handoff/preview-acceptance-fixture";
import { previewAcceptanceSurfaceEnabled } from "@/lib/ecosystem-handoff/preview-acceptance-route";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Preview acceptance | Ecosystem handoff",
  robots: { index: false, follow: false },
};

/**
 * Browser layout surface for the real handoff card.
 *
 * Preview only. Production returns 404 from middleware and from this page.
 * The cards are synthetic GameSpeed fixtures. Nothing here reads or writes
 * an athlete record, and the launchable link is not followed by the test.
 */
export default async function EcosystemHandoffAcceptancePage() {
  if (!previewAcceptanceSurfaceEnabled()) {
    notFound();
  }

  const identity = await getOptionalAuthenticatedIdentity();
  if (!identity.authenticated) {
    redirect("/sign-in");
  }

  const { manual, launchable } = buildPreviewAcceptanceHandoffs();

  return (
    <main id="main" className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-muted">
          Synthetic preview fixture
        </p>
        <h1 className="font-display text-2xl text-white">
          Ecosystem handoff acceptance
        </h1>
        <p className="text-sm leading-relaxed text-white/70">
          These cards are not this athlete&apos;s next step. They render the
          production handoff component with synthetic GameSpeed data so layout
          can be measured without changing a real record.
        </p>
      </header>
      <EcosystemHandoffCard handoff={manual} />
      <EcosystemHandoffCard handoff={launchable} />
    </main>
  );
}
