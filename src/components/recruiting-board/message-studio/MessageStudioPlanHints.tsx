"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  mapMessageStateToWeeklyActions,
  type MessageWeeklyPlanHints,
} from "@/lib/recruiting-board/message-studio/weekly-plan-mapping";
import type {
  MessageQueueItem,
  RecruitingMessageRecord,
} from "@/lib/recruiting-board/message-studio/types";

/**
 * Light Weekly Plan bridge: shows Message Studio next steps when a priority
 * message exists for the session.
 */
export function MessageStudioPlanHints({ sessionId }: { sessionId: string }) {
  const [hints, setHints] = useState<MessageWeeklyPlanHints | null>(null);
  const [schoolName, setSchoolName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(
          `/api/recruiting-board/${encodeURIComponent(sessionId)}/messages`,
          { credentials: "include" },
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          messages?: RecruitingMessageRecord[];
          queue?: MessageQueueItem[];
        };
        if (cancelled) return;

        const priority =
          data.messages?.find(
            (m) =>
              m.status === "ready_to_copy" ||
              m.status === "writing" ||
              m.status === "needs_athlete_review" ||
              m.status === "copied" ||
              m.status === "follow_up_due",
          ) ??
          data.messages?.[0] ??
          null;

        const queueItem = priority
          ? data.queue?.find((q) => q.messageId === priority.id)
          : data.queue?.find((q) => q.actionable && !q.doNotUse);

        setSchoolName(
          priority?.organizationName ?? queueItem?.organizationName ?? null,
        );
        setHints(mapMessageStateToWeeklyActions(priority));
      } catch {
        // Non-blocking on plan page
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (!hints || hints.actions.length === 0) return null;

  const href = `/dashboard/recruiting-board/drafts?session=${encodeURIComponent(sessionId)}`;

  return (
    <GlassPanel className="space-y-3" data-message-studio-plan-hints>
      <div>
        <h2 className="font-display text-lg text-white">Message Studio focus</h2>
        <p className="mt-1 text-sm text-muted">
          {schoolName
            ? `Next steps for ${schoolName}.`
            : "Open Message Studio for one priority school."}
        </p>
      </div>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-white/85">
        {hints.actions.map((action) => (
          <li key={action}>{action}</li>
        ))}
      </ol>
      <Link
        href={href}
        prefetch={false}
        className="inline-flex min-h-11 items-center rounded-sm bg-gold/20 px-4 text-sm font-medium text-gold transition hover:bg-gold/30"
      >
        Open Message Studio
      </Link>
    </GlassPanel>
  );
}
