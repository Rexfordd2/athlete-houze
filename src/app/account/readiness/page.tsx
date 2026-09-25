import type { Metadata } from "next";
import Link from "next/link";
import { AccountReadinessPanel } from "@/components/account/AccountReadinessPanel";
import { PageShell } from "@/components/athlete-houze/PageShell";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { defaultGuardianAssuranceAfterAttestation } from "@/lib/guardian-account/notices";
import { buildAccountReadinessView } from "@/lib/guardian-account/readiness";

export const metadata: Metadata = {
  title: "Account readiness | Athlete Houze",
  description:
    "Guardian-controlled account foundation readiness. Private athlete saving remains disabled until legal approval and migration gates pass.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Guarded account-foundation preview.
 * Public session tools remain available; private saving stays dormant.
 */
export default function AccountReadinessPage() {
  const view = buildAccountReadinessView({
    ageBand: null,
    activeController: "none",
    guardianRelationship: null,
    privateStorageConsent: null,
    assuranceStatus: defaultGuardianAssuranceAfterAttestation({
      emailControlVerified: false,
      relationshipAttested: false,
      approvalRecorded: false,
    }),
  });

  return (
    <PageShell
      label="Account · Foundation preview"
      title="Account readiness"
      subtitle="13+ guardian-controlled product model selected. Private athlete saving is blocked. Counsel approval, migrations, and feature activation are still required."
    >
      <div className="mx-auto max-w-3xl min-w-0 space-y-6 overflow-x-hidden px-1 pb-16 break-words">
        <GlassPanel className="space-y-4 p-5 sm:p-6">
          <p className="text-sm text-muted">
            This page shows the dormant guardian-controlled account foundation.
            It does not create a saved athlete profile and does not write private
            athlete data to production storage.
          </p>
          <div className="flex flex-wrap gap-4 text-sm">
            <Link
              href="/dashboard"
              prefetch={false}
              className="text-electric underline-offset-4 hover:underline"
            >
              Your athlete workspace
            </Link>
            <Link
              href="/recruiting-board"
              className="text-electric underline-offset-4 hover:underline"
            >
              Recruiting Board
            </Link>
            <Link
              href="/privacy"
              className="text-muted underline-offset-4 hover:underline"
            >
              Privacy
            </Link>
          </div>
        </GlassPanel>

        <GlassPanel className="p-5 sm:p-6">
          <AccountReadinessPanel initialView={view} />
        </GlassPanel>
      </div>
    </PageShell>
  );
}
