"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  COACH_TARGET_ACTION_LABELS,
  isCoachReviewEnabledClient,
} from "@/lib/recruiting-board/coach-review-client";
import { formatTargetLevel } from "@/lib/recruiting-board/target-board";
import { TARGET_STATUS_LABELS } from "@/lib/recruiting-board/target-status";
import type { CoachReviewPayload, CoachTargetAction } from "@/lib/recruiting-board/types";
import { cn } from "@/lib/cn";

async function fetchCoachReview(sessionId: string): Promise<CoachReviewPayload> {
  const res = await fetch(`/api/recruiting-board/${sessionId}/coach-review`);
  const json = (await res.json()) as CoachReviewPayload & { error?: string };
  if (!res.ok) {
    throw new Error(json.error ?? "Could not load coach review.");
  }
  return json;
}

async function patchCoachReview(
  sessionId: string,
  body: Record<string, string>,
): Promise<CoachReviewPayload> {
  const res = await fetch(`/api/recruiting-board/${sessionId}/coach-review`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as CoachReviewPayload & { error?: string };
  if (!res.ok) {
    throw new Error(json.error ?? "Coach review update failed.");
  }
  return json;
}

interface RecruitingCoachReviewPageProps {
  sessionId: string;
}

export function RecruitingCoachReviewPage({ sessionId }: RecruitingCoachReviewPageProps) {
  const [data, setData] = useState<CoachReviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const payload = await fetchCoachReview(sessionId);
        if (!cancelled) {
          setData(payload);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load coach review.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  async function handleAddNote() {
    if (!noteText.trim()) return;
    setSaving(true);
    try {
      const payload = await patchCoachReview(sessionId, {
        action: "add_note",
        text: noteText,
      });
      setData(payload);
      setNoteText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save note.");
    } finally {
      setSaving(false);
    }
  }

  async function handleTargetAction(targetId: string, coachAction: CoachTargetAction) {
    setSaving(true);
    try {
      const payload = await patchCoachReview(sessionId, {
        action: "target_action",
        targetId,
        coachAction,
      });
      setData(payload);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update target.");
    } finally {
      setSaving(false);
    }
  }

  if (!isCoachReviewEnabledClient()) {
    return (
      <GlassPanel>
        <p className="text-sm text-muted">
          Coach review is internal-only. Set{" "}
          <code className="text-white">NEXT_PUBLIC_ENABLE_COACH_REVIEW=true</code> in local dev to
          open this view.
        </p>
      </GlassPanel>
    );
  }

  if (loading && !data) {
    return <p className="text-sm text-muted">Loading coach review...</p>;
  }

  if (error && !data) {
    return <p className="text-sm text-red-300">{error}</p>;
  }

  if (!data) {
    return null;
  }

  const counts = [
    { label: "Best 25", value: data.outputCounts.best25 },
    { label: "Additional targets", value: data.outputCounts.additional },
    { label: "Drafts", value: data.outputCounts.drafts },
    { label: "Missing proof", value: data.outputCounts.missingProof },
    { label: "Manual review", value: data.outputCounts.manualReview },
    { label: "Fallback-only", value: data.outputCounts.fallbackOnly },
    { label: "Warning rows", value: data.outputCounts.warningRows },
  ];

  return (
    <div className="overflow-x-hidden space-y-6">
      <header className="space-y-2">
        <p className="font-hud text-xs uppercase tracking-wider text-amber-200">Internal coach review</p>
        <h1 className="font-display text-2xl text-white md:text-3xl">Session review</h1>
        <p className="max-w-3xl text-sm text-muted">
          Review board outputs and leave internal notes. No messages are sent from Athlete Houze.
        </p>
        <Link
          href={`/dashboard/recruiting-board/board?session=${encodeURIComponent(sessionId)}`}
          className="text-sm text-gold underline"
        >
          Open athlete board view
        </Link>
      </header>

      {error && <p className="text-sm text-red-300">{error}</p>}

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Athlete intake summary</h2>
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          {Object.entries(data.intakeSummary).map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-white">{value}</dd>
            </div>
          ))}
        </dl>
      </GlassPanel>

      <GlassPanel className="space-y-2">
        <h2 className="font-display text-lg text-white">Build status</h2>
        <p className="text-sm text-white">{data.buildStatus.statusText}</p>
        <p className="text-xs text-muted">
          Stage: {data.buildStatus.stage} · Status: {data.buildStatus.status}
        </p>
        {data.buildStatus.error && (
          <p className="text-xs text-amber-200">{data.buildStatus.error}</p>
        )}
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Output counts</h2>
        <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
          {counts.map((item) => (
            <div key={item.label} className="rounded-sm border border-white/10 bg-black/20 p-2.5 sm:p-3">
              <dt className="text-[11px] leading-snug text-muted sm:text-xs">{item.label}</dt>
              <dd className="mt-1 font-display text-xl text-white">{item.value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted">
          Confirmed current: {data.verificationProgress.verified} /{" "}
          {data.verificationProgress.total} source links opened and confirmed still correct
        </p>
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Top 5 to verify first</h2>
        <ul className="space-y-2 text-sm">
          {data.top5Targets.map((target, index) => (
            <li
              key={target.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-white/10 bg-black/20 px-3 py-2"
            >
              <span className="text-white">
                #{index + 1} {target.organizationName}
              </span>
              <span className="text-xs text-muted">{formatTargetLevel(target.opportunityLevel)}</span>
            </li>
          ))}
        </ul>
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Proof checklist</h2>
        {data.proofChecklist.length === 0 ? (
          <p className="text-sm text-muted">No proof gaps flagged.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {data.proofChecklist.map((item) => (
              <li key={item.id} className="rounded-sm border border-white/10 bg-black/20 p-3">
                <p className="font-medium text-white">{item.whatIsMissing}</p>
                <p className="text-xs text-muted">{item.priority} priority</p>
                <p className="mt-1 text-white/90">{item.whyItMatters}</p>
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Warning rows</h2>
        {data.warningRows.length === 0 ? (
          <p className="text-sm text-muted">No warning rows right now.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {data.warningRows.map((row) => (
              <li key={row.targetId} className="rounded-sm border border-amber-500/20 bg-amber-500/5 p-3">
                <p className="break-words font-medium text-white">
                  #{row.targetRank} {row.organizationName}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-amber-100">{row.labels.join(" · ")}</p>
                {row.messages.length > 0 && (
                  <p className="mt-2 text-sm leading-relaxed text-amber-100/90">{row.messages.join(" ")}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Session notes</h2>
        <div className="space-y-2">
          <textarea
            value={noteText}
            onChange={(event) => setNoteText(event.target.value)}
            rows={3}
            placeholder="Internal note for coaches only. Do not add private athlete contact info."
            className="min-h-12 w-full rounded-sm border border-white/15 bg-black/30 p-3 text-base text-white/90 outline-none focus:border-gold/40 sm:text-sm"
          />
          <button
            type="button"
            disabled={saving || !noteText.trim()}
            onClick={() => void handleAddNote()}
            className={cn(
              "min-h-12 w-full rounded-sm border px-4 py-2.5 text-sm sm:w-auto",
              saving || !noteText.trim()
                ? "cursor-not-allowed border-white/10 text-muted"
                : "border-gold/40 text-gold hover:bg-gold/10",
            )}
          >
            Add internal note
          </button>
        </div>
        {data.coachNotes.length === 0 ? (
          <p className="text-sm text-muted">No internal notes yet.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {data.coachNotes.map((note) => (
              <li key={note.id} className="rounded-sm border border-white/10 bg-black/20 p-3">
                <p className="text-white/90">{note.text}</p>
                <p className="mt-1 text-xs text-muted">
                  {new Date(note.createdAt).toLocaleString()}
                </p>
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h2 className="font-display text-lg text-white">Coach target actions</h2>
        <p className="text-sm text-muted">
          Update athlete-facing workflow status. No outreach is sent from here.
        </p>
        <ul className="space-y-3">
          {data.targets.map((target) => (
            <li
              key={target.id}
              className="space-y-2 rounded-sm border border-white/10 bg-black/20 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium text-white">
                  #{target.targetRank} {target.organizationName}
                </p>
                <span className="text-xs text-muted">
                  {TARGET_STATUS_LABELS[target.workflowStatus]}
                </span>
              </div>
              {target.warningLabels.length > 0 && (
                <p className="text-xs text-amber-100">{target.warningLabels.join(" · ")}</p>
              )}
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {(
                  Object.entries(COACH_TARGET_ACTION_LABELS) as [CoachTargetAction, string][]
                ).map(([action, label]) => (
                  <button
                    key={action}
                    type="button"
                    disabled={saving}
                    onClick={() => void handleTargetAction(target.id, action)}
                    className="min-h-11 flex-1 rounded-sm border border-white/15 px-3 py-2 text-sm text-white hover:bg-white/10 sm:flex-none"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </GlassPanel>
    </div>
  );
}
