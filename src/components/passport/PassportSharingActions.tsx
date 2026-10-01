"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import {
  approvePassportAction,
  createPassportShareLinkAction,
  publishPassportAction,
  rejectPassportAction,
} from "@/app/actions/passport-actions";
import type { PublicationEligibility } from "@/lib/passport/publication-eligibility";

const AUDIENCES = ["coach", "recruiter", "parent", "sponsor"] as const;

type ShareAudience = (typeof AUDIENCES)[number];

interface PassportSharingActionsProps {
  passportId: string;
  status: string;
  approvalStatus: string;
  humanReviewRequired: boolean;
  expectedUpdatedAt: string | null;
  eligibility: PublicationEligibility | null;
  /** Author rights: publish and mint share links. */
  canManage: boolean;
  /** Reviewer rights: approve or reject. Never the athlete themselves. */
  canReview: boolean;
  /** True when evidence changed after the last approval. Re-review is required to share it. */
  shareScopeStale?: boolean;
  /** True when no valid reviewed proof-card scope exists. */
  shareReviewRequired?: boolean;
}

type ActionResult = {
  success: boolean;
  error?: string;
  code?: string;
  eligibility?: PublicationEligibility;
};

export function PassportSharingActions({
  passportId,
  status,
  approvalStatus,
  humanReviewRequired,
  expectedUpdatedAt,
  eligibility,
  canManage,
  canReview,
  shareScopeStale = false,
  shareReviewRequired = false,
}: PassportSharingActionsProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [audience, setAudience] = useState<ShareAudience>("coach");
  const [expiresInDays, setExpiresInDays] = useState<"" | "7" | "30" | "90">("7");
  const [reason, setReason] = useState("");
  const audienceId = useId();
  const expiryId = useId();
  const reasonId = useId();

  function run(label: string, action: () => Promise<ActionResult>) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await action();
      if (!result.success) {
        setError(result.error ?? `${label} failed`);
        return;
      }
      setNotice(`${label} complete.`);
      router.refresh();
    });
  }

  const published = status === "published";
  const approvalBlocked = humanReviewRequired && approvalStatus !== "approved";
  const needsShareReview = shareReviewRequired || shareScopeStale;
  const publishBlocked =
    published ||
    approvalBlocked ||
    (eligibility != null && !eligibility.eligible);

  return (
    <GlassPanel
      data-passport-id={passportId}
      data-publication-eligible={eligibility?.eligible ? "true" : "false"}
      data-readiness-score={eligibility?.currentScore ?? ""}
      data-review-status={approvalStatus}
      data-passport-status={status}
      data-passport-updated-at={expectedUpdatedAt ?? ""}
      data-share-scope-stale={shareScopeStale ? "true" : "false"}
      data-share-review-required={shareReviewRequired ? "true" : "false"}
    >
      <h2 className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Publication and sharing
      </h2>
      <p className="mt-2 text-sm text-muted">
        Review status and publication eligibility are separate. Approval does
        not publish. Completeness must still reach {eligibility?.threshold ?? 60}.
        Share links only ever expose the published, approved, share-safe view.
        Choose coach or recruiter for college outreach. Nothing is sent anywhere
        — a link is created for you to hand out. Revoking a link stops the public
        page; it cannot recall a message already sent.
      </p>

      <div className="mt-4 grid gap-2 text-sm text-white/85 sm:grid-cols-2">
        <p>
          <span className="text-muted">Review:</span>{" "}
          <span className="capitalize">{approvalStatus.replaceAll("_", " ")}</span>
        </p>
        <p>
          <span className="text-muted">Publication:</span>{" "}
          {published
            ? "Published"
            : eligibility?.eligible
              ? "Eligible to publish"
              : "Not yet eligible"}
        </p>
      </div>

      {canReview ? (
        <div className="mt-4 space-y-3 rounded-sm border border-white/10 p-4">
          <p className="font-hud text-xs uppercase tracking-[0.18em] text-electric">
            Reviewer decision
          </p>
          <div className="flex flex-wrap gap-2">
            <GlowButton
              disabled={pending || (approvalStatus === "approved" && !needsShareReview)}
              onClick={() =>
                run("Approval", () => approvePassportAction(passportId))
              }
            >
              {shareReviewRequired && approvalStatus === "approved"
                ? "Approve reviewed proof"
                : shareScopeStale && approvalStatus === "approved"
                  ? "Re-approve new evidence"
                  : "Approve"}
            </GlowButton>
            <GlowButton
              variant="ghost"
              disabled={pending || !reason.trim()}
              onClick={() =>
                run("Rejection", () => rejectPassportAction(passportId, reason))
              }
            >
              Request changes
            </GlowButton>
          </div>
          <label htmlFor={reasonId} className="block text-xs text-muted">
            Reason (required to request changes)
          </label>
          <textarea
            id={reasonId}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={2}
            className="w-full rounded-sm border border-white/15 bg-black/40 px-3 py-2 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
          />
        </div>
      ) : null}

      {canManage ? (
        <div className="mt-4 space-y-3">
          {approvalBlocked ? (
            <p className="text-sm text-amber-200">
              This passport needs reviewer approval before it can be published.
            </p>
          ) : null}
          {shareReviewRequired ? (
            <p
              className="text-sm text-amber-200"
              role="status"
              data-share-review-required-message
            >
              Review required before sharing. A reviewer must approve the exact
              proof a coach may see. Publishing or an old approval status does
              not reconstruct that review. Private editing stays available.
            </p>
          ) : null}
          {!approvalBlocked && !shareReviewRequired && shareScopeStale ? (
            <p className="text-sm text-amber-200">
              New or edited proof was added after the last approval. It stays
              private until a reviewer approves that exact selection. Publishing
              does not change this.
            </p>
          ) : null}
          {!approvalBlocked && eligibility && !eligibility.eligible && !published ? (
            <div className="space-y-2 text-sm text-amber-200">
              <p>{eligibility.blockers[0]?.message ?? "Not eligible to publish yet."}</p>
              {eligibility.nextAction ? (
                <Link
                  href={eligibility.nextAction.href}
                  prefetch={false}
                  className="inline-flex min-h-11 items-center text-electric hover:underline"
                >
                  Next: {eligibility.nextAction.label}
                </Link>
              ) : null}
            </div>
          ) : null}
          <GlowButton
            disabled={pending || publishBlocked}
            onClick={() =>
              run("Publish", () =>
                publishPassportAction(passportId, {
                  expectedUpdatedAt,
                }),
              )
            }
          >
            {published ? "Published" : "Publish passport"}
          </GlowButton>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor={audienceId}
                className="block font-hud text-xs uppercase tracking-[0.18em] text-muted"
              >
                Share with
              </label>
              <select
                id={audienceId}
                value={audience}
                onChange={(event) =>
                  setAudience(event.target.value as ShareAudience)
                }
                className="mt-1 min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                {AUDIENCES.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor={expiryId}
                className="block font-hud text-xs uppercase tracking-[0.18em] text-muted"
              >
                Expires
              </label>
              <select
                id={expiryId}
                value={expiresInDays}
                onChange={(event) =>
                  setExpiresInDays(event.target.value as "" | "7" | "30" | "90")
                }
                className="mt-1 min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-sm text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                <option value="7">In 7 days</option>
                <option value="30">In 30 days</option>
                <option value="90">In 90 days</option>
                <option value="">No expiry</option>
              </select>
            </div>
            <GlowButton
              variant="ghost"
              disabled={pending || !published || shareReviewRequired}
              onClick={() =>
                run("Share link", () =>
                  createPassportShareLinkAction(
                    passportId,
                    audience,
                    expiresInDays
                      ? { expiresInDays: Number(expiresInDays) }
                      : undefined,
                  ),
                )
              }
            >
              Create share link
            </GlowButton>
          </div>
          {!published ? (
            <p className="text-xs text-muted">
              Share links become available once the passport is published.
            </p>
          ) : shareReviewRequired ? (
            <p className="text-xs text-muted">
              Share links stay unavailable until a reviewer approves the
              proof-card snapshot.
            </p>
          ) : null}
        </div>
      ) : null}

      {!canManage && !canReview ? (
        <p className="mt-4 text-sm text-muted">
          You have read access to this passport. Publishing and sharing are
          handled by the athlete or an authorized operator.
        </p>
      ) : null}

      {pending ? (
        <p className="mt-3 text-sm text-electric" role="status">
          Working…
        </p>
      ) : null}
      {notice ? (
        <p className="mt-3 text-sm text-white/80" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 text-sm text-rose-300" role="alert">
          {error}
        </p>
      ) : null}
    </GlassPanel>
  );
}
