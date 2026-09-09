import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { SurfaceTabLinks } from "@/components/ui/SurfaceTabLinks";
import {
  SUPPORT_BOARD_TABS,
  supportBoardTabHref,
  type SupportBoardTabId,
} from "@/lib/support-team/board-tabs";
import {
  checkInKindLabel,
  checkInTriggerReason,
} from "@/lib/support-team/family-summary";
import type { ParentCoachBoardModel } from "@/lib/support-team/load-board";
import { FamilySummaryPanel } from "./FamilySummaryPanel";
import { SupportCheckInPanel } from "./SupportCheckInPanel";
import { SupportMembersPanel } from "./SupportMembersPanel";

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString();
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function ParentCoachBoard({
  board,
  activeTab,
}: {
  board: ParentCoachBoardModel;
  activeTab: SupportBoardTabId;
}) {
  const openTasks = board.openRequests.length;
  const isCoachViewer = /coach/i.test(board.viewerRoleLabel);

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Parent/Coach Board
        </p>
        <h1 className="font-display text-3xl text-white">
          {board.athleteDisplayName}
        </h1>
        <p className="text-sm text-muted">
          You are viewing as {board.viewerRoleLabel}. Everyone here sees only
          what their role permits — parents cannot send athlete outreach, and
          coaches never receive family, academic, or private recovery details.
        </p>
      </header>

      <SurfaceTabLinks
        label="Parent/Coach Board views"
        tabs={SUPPORT_BOARD_TABS.map((tab) =>
          tab.id === "tasks" ? { ...tab, badge: openTasks || null } : { ...tab },
        )}
        activeId={activeTab}
        hrefFor={(id) => supportBoardTabHref(id as SupportBoardTabId)}
      />

      {activeTab === "reviews" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <GlassPanel>
            <h2 className="font-hud text-xs uppercase tracking-[0.18em] text-gold">
              Recent check-ins
            </h2>
            {board.checkIns.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                No check-ins are visible to you yet. They appear here as team
                members submit them.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {board.checkIns.slice(0, 10).map((checkIn) => (
                  <li
                    key={checkIn.id}
                    className="rounded-sm border border-white/10 p-3"
                  >
                    <p className="text-sm text-white">
                      {checkInKindLabel(checkIn.kind)}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {formatDateTime(checkIn.submittedAt)}
                      {checkIn.actorLabel ? ` · ${checkIn.actorLabel}` : ""}
                    </p>
                    <dl className="mt-2 space-y-1 text-sm">
                      {Object.entries(
                        checkIn.payload as Record<string, unknown>,
                      )
                        .filter(
                          ([, value]) =>
                            typeof value === "string" && value.trim(),
                        )
                        .slice(0, 6)
                        .map(([key, value]) => (
                          <div key={key}>
                            <dt className="text-xs uppercase tracking-wide text-muted">
                              {key.replace(/([a-z0-9])([A-Z])/g, "$1 $2")}
                            </dt>
                            <dd className="text-white/85">{String(value)}</dd>
                          </div>
                        ))}
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </GlassPanel>

          <div className="space-y-6">
            {board.signalReasons.length > 0 ? (
              <GlassPanel accentColor="#3d8bfd">
                <h2 className="font-hud text-xs uppercase tracking-[0.18em] text-electric">
                  Why the board is asking
                </h2>
                <ul className="mt-3 space-y-2 text-sm text-white/85">
                  {board.signalReasons.map((reason) => (
                    <li key={reason}>• {reason}</li>
                  ))}
                </ul>
              </GlassPanel>
            ) : null}
            {!isCoachViewer ? (
              <FamilySummaryPanel summary={board.familySummary} />
            ) : null}
          </div>
        </div>
      ) : null}

      {activeTab === "tasks" ? (
        <div className="space-y-6">
          <GlassPanel>
            <h2 className="font-hud text-xs uppercase tracking-[0.18em] text-gold">
              Open requests for you
            </h2>
            {board.openRequests.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                Nothing is open for you. Requests are raised only when a real
                signal calls for one — a film gap, an open barrier, evidence
                waiting on review, or an overdue review — not on a weekly timer.
              </p>
            ) : (
              <ul className="mt-4 space-y-3 text-sm">
                {board.openRequests.map((request) => {
                  const due = formatDate(request.dueAt);
                  const reason = checkInTriggerReason(request.triggerKey);
                  return (
                    <li key={request.id}>
                      <p className="text-white">
                        {checkInKindLabel(request.kind)}
                        {due ? (
                          <span className="text-muted"> · due {due}</span>
                        ) : null}
                      </p>
                      {reason ? (
                        <p className="mt-0.5 text-xs text-muted">{reason}</p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </GlassPanel>

          <SupportCheckInPanel
            kind={board.submittableKind}
            viewerRoleLabel={board.viewerRoleLabel}
            athleteId={board.athleteId}
            openRequests={board.openRequests.map((request) => ({
              id: request.id,
              kind: request.kind,
            }))}
          />
        </div>
      ) : null}

      {activeTab === "members" ? (
        <div className="space-y-6">
          <SupportMembersPanel
            members={board.members}
            pendingInvites={board.pendingInvites}
            canManageMembers={board.canManageMembers}
            deliveryHonestyNote={board.deliveryHonestyNote}
            athleteId={board.athleteId}
          />

          {board.canManageMembers ? (
            <GlassPanel>
              <h2 className="font-hud text-xs uppercase tracking-[0.18em] text-gold">
                Access log
              </h2>
              {board.auditEvents.length === 0 ? (
                <p className="mt-3 text-sm text-muted">No changes recorded yet.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs text-muted">
                  {board.auditEvents.map((event) => (
                    <li key={event.id}>
                      <span className="text-white">
                        {event.action.replaceAll("_", " ")}
                      </span>{" "}
                      — {event.summary} · {formatDateTime(event.createdAt)}
                    </li>
                  ))}
                </ul>
              )}
            </GlassPanel>
          ) : null}
        </div>
      ) : null}

      {!isCoachViewer ? (
        <p className="text-xs text-muted">
          Need the printable version for a family meeting?{" "}
          <Link
            href="/dashboard/parent-summary"
            prefetch={false}
            className="text-electric underline underline-offset-2 hover:underline"
          >
            Open the family summary
          </Link>
          .
        </p>
      ) : null}
    </div>
  );
}
