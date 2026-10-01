"use client";

import { useMemo, useState } from "react";
import { AgeBandChooser } from "@/components/account/AgeBandChooser";
import {
  ADULT_TRANSITION_PREVIEW_NOTICE,
  DELETION_RETENTION_NOTICE,
  EXPORT_UNAVAILABLE_NOTICE,
  type AccountAgeBand,
  type AgeBandEntryDecision,
} from "@/lib/guardian-account/client";
import type { AccountReadinessView } from "@/lib/guardian-account/readiness";

type AccountReadinessPanelProps = {
  initialView: AccountReadinessView;
};

function StatusRow({
  title,
  label,
  detail,
  extra,
}: {
  title: string;
  label: string;
  detail: string;
  extra?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-sm border border-white/10 bg-white/[0.02] p-4">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-hud text-[11px] uppercase tracking-[0.2em] text-gold">
          {title}
        </h3>
        <span className="font-hud text-[10px] uppercase tracking-wider text-electric">
          {label}
        </span>
      </div>
      <p className="mt-2 break-words text-sm text-muted">{detail}</p>
      {extra}
    </div>
  );
}

export function AccountReadinessPanel({ initialView }: AccountReadinessPanelProps) {
  const [ageBand, setAgeBand] = useState<AccountAgeBand | null>(
    initialView.ageBandStatus.ageBand,
  );
  const [decision, setDecision] = useState<AgeBandEntryDecision | null>(null);

  const controllerDetail = useMemo(() => {
    if (!decision) return initialView.accountController.detail;
    if (decision.ageBand === "ages_13_17") {
      return "Guardian-controlled family account required. No athlete session intake is persisted from this preview.";
    }
    if (decision.ageBand === "ages_18_plus") {
      return "Adult self-controlled ownership path. Saved-profile creation remains disabled.";
    }
    return "Under-13 saved accounts are blocked. No identifying information is collected.";
  }, [decision, initialView.accountController.detail]);

  return (
    <div className="min-w-0 space-y-6 overflow-x-hidden break-words">
      <AgeBandChooser
        onResolved={(next) => {
          setAgeBand(next.ageBand);
          setDecision(next);
        }}
      />

      <section className="min-w-0 space-y-3" aria-labelledby="readiness-heading">
        <h2 id="readiness-heading" className="font-display text-xl text-white">
          Account readiness
        </h2>
        <p className="text-sm text-muted">
          Foundation preview only. Private athlete saving is not live. Statuses
          below are honest product gates, not legal determinations.
        </p>

        <div className="grid gap-3">
          <StatusRow
            title="Age-band status"
            label={
              ageBand
                ? ageBand === "under_13"
                  ? "Disabled"
                  : "Ready"
                : initialView.ageBandStatus.label
            }
            detail={
              decision?.explanation ?? initialView.ageBandStatus.detail
            }
          />
          <StatusRow
            title="Account controller"
            label={
              ageBand === "ages_13_17"
                ? "Pending guardian action"
                : ageBand === "ages_18_plus"
                  ? "Information needed"
                  : ageBand === "under_13"
                    ? "Disabled"
                    : initialView.accountController.label
            }
            detail={controllerDetail}
          />
          <StatusRow
            title="Guardian relationship"
            label={initialView.guardianRelationship.label}
            detail={initialView.guardianRelationship.detail}
            extra={
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted">
                {initialView.guardianRelationship.assuranceLabels.map((label) => (
                  <li key={label}>{label}</li>
                ))}
              </ul>
            }
          />
          <StatusRow
            title="Approval status"
            label={initialView.approvalStatus.label}
            detail={initialView.approvalStatus.detail}
          />
          <StatusRow
            title="Legal-document readiness"
            label={initialView.legalDocumentReadiness.label}
            detail={initialView.legalDocumentReadiness.detail}
          />
          <StatusRow
            title="Private-saving eligibility"
            label={initialView.privateSavingEligibility.label}
            detail={initialView.privateSavingEligibility.detail}
            extra={
              <p className="mt-2 font-hud text-[10px] uppercase tracking-wider text-muted">
                {initialView.privateSavingEligibility.reasonCodes.join(" · ")}
              </p>
            }
          />
          <StatusRow
            title="Sharing status"
            label={initialView.sharingStatus.label}
            detail={initialView.sharingStatus.detail}
          />
          <StatusRow
            title="Privacy controls"
            label={initialView.privacyControls.label}
            detail={initialView.privacyControls.detail}
            extra={
              <ul className="mt-3 space-y-2 text-xs text-muted">
                <li>Revoke guardian approval — preview</li>
                <li>Pause athlete access — preview</li>
                <li>Request correction — preview</li>
                <li>Request deletion — preview ({DELETION_RETENTION_NOTICE})</li>
                <li>Request export — preview ({EXPORT_UNAVAILABLE_NOTICE})</li>
                <li>{ADULT_TRANSITION_PREVIEW_NOTICE}</li>
              </ul>
            }
          />
        </div>
      </section>

      {initialView.remainingRequirements.length > 0 ? (
        <section
          className="rounded-sm border border-amber-500/30 bg-amber-500/10 p-4"
          aria-labelledby="remaining-heading"
        >
          <h2
            id="remaining-heading"
            className="font-hud text-[11px] uppercase tracking-[0.2em] text-amber-100"
          >
            Remaining requirements
          </h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-50/90">
            {initialView.remainingRequirements.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-amber-50/80">
            Public session-only Recruiting Board and Command Center stay available
            without creating an account. There is no pressure to unlock saved
            profiles.
          </p>
          <p className="mt-3">
            <a
              href="/experience"
              className="inline-flex min-h-11 items-center text-sm text-gold underline-offset-4 hover:underline"
            >
              Continue with session-only Command Center
            </a>
          </p>
        </section>
      ) : null}
    </div>
  );
}
