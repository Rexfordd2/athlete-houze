"use client";

import { useId, useState, useTransition } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { GlowButton } from "@/components/ui/GlowButton";
import {
  approvePassportAction,
  createPassportShareLinkAction,
  publishPassportAction,
  rejectPassportAction,
} from "@/app/actions/passport-actions";

const AUDIENCES = ["coach", "recruiter", "parent", "sponsor"] as const;

type ShareAudience = (typeof AUDIENCES)[number];

interface PassportSharingActionsProps {
  passportId: string;
  status: string;
  approvalStatus: string;
  humanReviewRequired: boolean;
  /** Author rights: publish and mint share links. */
  canManage: boolean;
  /** Reviewer rights: approve or reject. Never the athlete themselves. */
  canReview: boolean;
}

type ActionResult = { success: boolean; error?: string };

export function PassportSharingActions({
  passportId,
  status,
  approvalStatus,
  humanReviewRequired,
  canManage,
  canReview,
}: PassportSharingActionsProps) {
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
    });
  }

  const published = status === "published";
  const approvalBlocked = humanReviewRequired && approvalStatus !== "approved";

  return (
    <GlassPanel data-passport-id={passportId}>
      <h2 className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Publication and sharing
      </h2>
      <p className="mt-2 text-sm text-muted">
        Share links only ever expose the published, approved, share-safe view.
        Choose coach or recruiter for college outreach. Nothing is sent anywhere
        — a link is created for you to hand out. Revoking a link stops the public
        page; it cannot recall a message already sent.
      </p>

      {canReview ? (
        <div className="mt-4 space-y-3 rounded-sm border border-white/10 p-4">
          <p className="font-hud text-xs uppercase tracking-[0.18em] text-electric">
            Reviewer decision
          </p>
          <div className="flex flex-wrap gap-2">
            <GlowButton
              disabled={pending || approvalStatus === "approved"}
              onClick={() =>
                run("Approval", () => approvePassportAction(passportId))
              }
            >
              Approve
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
          <GlowButton
            disabled={pending || published || approvalBlocked}
            onClick={() => run("Publish", () => publishPassportAction(passportId))}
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
              disabled={pending || !published}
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
