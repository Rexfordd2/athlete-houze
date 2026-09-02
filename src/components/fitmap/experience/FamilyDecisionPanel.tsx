"use client";

import { useEffect, useState } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { authorizedRecruitingBoardFetch } from "@/lib/recruiting-board/authorized-board-fetch";
import {
  FAMILY_QUESTION_GROUPS,
  FAMILY_QUESTION_TEMPLATES,
  buildFamilySummaryText,
  emptyFamilyWorkspace,
  type FamilyActor,
  type FamilyDecisionWorkspace,
  type FamilyQuestionGroup,
} from "@/lib/fitmap/experience/family-decision";

export function FamilyDecisionPanel({
  sessionId,
  targetId,
  organizationName,
}: {
  sessionId: string;
  targetId: string;
  organizationName: string;
}) {
  const [workspace, setWorkspace] = useState<FamilyDecisionWorkspace>(
    emptyFamilyWorkspace(sessionId, targetId),
  );
  const [actor, setActor] = useState<FamilyActor>("athlete");
  const [status, setStatus] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    authorizedRecruitingBoardFetch(
      `/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap/family?targetId=${encodeURIComponent(targetId)}`,
    )
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json.workspace) setWorkspace(json.workspace);
        if (json.actor) setActor(json.actor);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [sessionId, targetId]);

  async function save(patch: Record<string, unknown>, createSummary = false) {
    setStatus("Saving…");
    const res = await authorizedRecruitingBoardFetch(
      `/api/recruiting-board/${encodeURIComponent(sessionId)}/fitmap/family`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetId, ...patch, createSummary }),
      },
    );
    const json = await res.json();
    if (!res.ok) {
      setStatus(json.error ?? "Could not save.");
      return;
    }
    setWorkspace(json.workspace);
    setStatus("Saved.");
    if (createSummary) {
      setSummary(
        buildFamilySummaryText({
          organizationName,
          workspace: json.workspace,
          actor,
        }),
      );
    }
  }

  return (
    <div className="space-y-4">
      <GlassPanel className="space-y-3">
        <h3 className="font-display text-lg text-white">Priorities and notes</h3>
        <label className="block text-sm text-muted">
          Athlete priorities
          <textarea
            className="mt-1 w-full rounded-sm border border-white/10 bg-black/30 p-2 text-white"
            rows={3}
            value={workspace.athletePriorities}
            disabled={actor === "guardian"}
            onChange={(event) =>
              setWorkspace((current) => ({
                ...current,
                athletePriorities: event.target.value,
              }))
            }
          />
        </label>
        <label className="block text-sm text-muted">
          Parent / guardian priorities
          <textarea
            className="mt-1 w-full rounded-sm border border-white/10 bg-black/30 p-2 text-white"
            rows={3}
            value={workspace.parentPriorities}
            disabled={actor === "athlete"}
            onChange={(event) =>
              setWorkspace((current) => ({
                ...current,
                parentPriorities: event.target.value,
              }))
            }
          />
        </label>
        <label className="block text-sm text-muted">
          Shared notes
          <textarea
            className="mt-1 w-full rounded-sm border border-white/10 bg-black/30 p-2 text-white"
            rows={3}
            value={workspace.sharedNotes}
            onChange={(event) =>
              setWorkspace((current) => ({ ...current, sharedNotes: event.target.value }))
            }
          />
        </label>
        {actor === "athlete" ? (
          <label className="block text-sm text-muted">
            Private athlete notes
            <textarea
              className="mt-1 w-full rounded-sm border border-white/10 bg-black/30 p-2 text-white"
              rows={3}
              value={workspace.athletePrivateNotes}
              onChange={(event) =>
                setWorkspace((current) => ({
                  ...current,
                  athletePrivateNotes: event.target.value,
                }))
              }
            />
          </label>
        ) : (
          <label className="block text-sm text-muted">
            Private guardian notes
            <textarea
              className="mt-1 w-full rounded-sm border border-white/10 bg-black/30 p-2 text-white"
              rows={3}
              value={workspace.guardianPrivateNotes}
              onChange={(event) =>
                setWorkspace((current) => ({
                  ...current,
                  guardianPrivateNotes: event.target.value,
                }))
              }
            />
          </label>
        )}
        <label className="block text-sm text-muted">
          Unresolved concerns
          <textarea
            className="mt-1 w-full rounded-sm border border-white/10 bg-black/30 p-2 text-white"
            rows={3}
            value={workspace.unresolvedConcerns}
            onChange={(event) =>
              setWorkspace((current) => ({
                ...current,
                unresolvedConcerns: event.target.value,
              }))
            }
          />
        </label>
        <button
          type="button"
          className="min-h-11 font-hud text-xs uppercase tracking-wider text-electric"
          onClick={() =>
            save({
              athletePriorities: workspace.athletePriorities,
              parentPriorities: workspace.parentPriorities,
              sharedNotes: workspace.sharedNotes,
              athletePrivateNotes: workspace.athletePrivateNotes,
              guardianPrivateNotes: workspace.guardianPrivateNotes,
              unresolvedConcerns: workspace.unresolvedConcerns,
            })
          }
        >
          Save notes
        </button>
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h3 className="font-display text-lg text-white">Visit checklist</h3>
        <ul className="space-y-2">
          {workspace.visitChecklist.map((item, index) => (
            <li key={item.id}>
              <label className="flex min-h-11 items-center gap-2 text-sm text-white">
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={(event) => {
                    const next = workspace.visitChecklist.map((row, rowIndex) =>
                      rowIndex === index ? { ...row, done: event.target.checked } : row,
                    );
                    setWorkspace((current) => ({ ...current, visitChecklist: next }));
                  }}
                />
                {item.label}
              </label>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="min-h-11 font-hud text-xs uppercase tracking-wider text-electric"
          onClick={() => save({ visitChecklist: workspace.visitChecklist })}
        >
          Save checklist
        </button>
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h3 className="font-display text-lg text-white">Questions to ask</h3>
        {FAMILY_QUESTION_GROUPS.map((group: FamilyQuestionGroup) => (
          <label key={group} className="block text-sm text-muted">
            {group.replaceAll("_", " ")}
            <p className="text-xs">{FAMILY_QUESTION_TEMPLATES[group][0]}</p>
            <textarea
              className="mt-1 w-full rounded-sm border border-white/10 bg-black/30 p-2 text-white"
              rows={2}
              value={workspace.questions[group]}
              onChange={(event) =>
                setWorkspace((current) => ({
                  ...current,
                  questions: { ...current.questions, [group]: event.target.value },
                }))
              }
            />
          </label>
        ))}
        <button
          type="button"
          className="min-h-11 font-hud text-xs uppercase tracking-wider text-electric"
          onClick={() => save({ questions: workspace.questions })}
        >
          Save questions
        </button>
      </GlassPanel>

      <GlassPanel className="space-y-3">
        <h3 className="font-display text-lg text-white">Printable family summary</h3>
        <p className="text-xs text-muted">
          Parent/coach-safe. Private notes are omitted. This is not a prediction.
        </p>
        <button
          type="button"
          className="min-h-11 font-hud text-xs uppercase tracking-wider text-electric"
          onClick={() => save({}, true)}
        >
          Create family summary
        </button>
        {summary ? (
          <pre className="whitespace-pre-wrap text-xs text-white">{summary}</pre>
        ) : null}
      </GlassPanel>
      {status ? (
        <p className="text-xs text-muted" role="status">
          {status}
        </p>
      ) : null}
    </div>
  );
}
