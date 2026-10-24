"use client";

import { useEffect, useState } from "react";
import { HydrationSafeTextarea } from "@/components/ui/HydrationSafeField";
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

function WorkspaceSection({
  eyebrow,
  title,
  detail,
  defaultOpen = false,
  children,
}: {
  eyebrow: string;
  title: string;
  detail: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group rounded-lg border border-white/10 bg-white/[0.03]"
    >
      <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-hud text-[10px] uppercase tracking-[0.16em] text-electric">
            {eyebrow}
          </span>
          <span className="mt-0.5 block font-display text-lg text-white">{title}</span>
          <span className="mt-1 block text-xs leading-relaxed text-white/40">{detail}</span>
        </span>
        <span className="shrink-0 text-electric transition group-open:rotate-45" aria-hidden="true">
          +
        </span>
      </summary>
      <div className="space-y-4 border-t border-white/10 p-4">{children}</div>
    </details>
  );
}

const fieldClassName =
  "mt-1 min-h-24 w-full rounded-lg border border-white/10 bg-black/25 p-3 text-base text-white outline-none placeholder:text-white/25 focus:border-electric/45 focus:ring-2 focus:ring-electric/15 disabled:cursor-not-allowed disabled:opacity-45";

const buttonClassName =
  "inline-flex min-h-11 items-center justify-center rounded-md bg-electric px-4 font-hud text-xs font-bold uppercase tracking-[0.08em] text-carbon transition hover:bg-sky-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/70 disabled:opacity-45";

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
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    authorizedRecruitingBoardFetch(
      "/api/recruiting-board/" +
        encodeURIComponent(sessionId) +
        "/fitmap/family?targetId=" +
        encodeURIComponent(targetId),
    )
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((json) => {
        if (cancelled || !json) return;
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
    setSaving(true);
    try {
      const res = await authorizedRecruitingBoardFetch(
        "/api/recruiting-board/" + encodeURIComponent(sessionId) + "/fitmap/family",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetId, ...patch, createSummary }),
        },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.workspace) {
        setStatus(typeof json.error === "string" ? json.error : "Could not save this workspace.");
        return;
      }
      setWorkspace(json.workspace);
      setStatus(createSummary ? "Family summary created." : "Saved.");
      if (createSummary) {
        setSummary(
          buildFamilySummaryText({
            organizationName,
            workspace: json.workspace,
            actor,
          }),
        );
      }
    } catch {
      setStatus("Could not save this workspace. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const completedVisitItems = workspace.visitChecklist.filter((item) => item.done).length;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-white/10 bg-black/20 p-3">
          <p className="font-display text-lg text-white capitalize">{actor}</p>
          <p className="text-[10px] uppercase tracking-wider text-white/40">Current workspace</p>
        </div>
        <div className="rounded-lg border border-white/10 bg-black/20 p-3">
          <p className="font-display text-lg text-electric">
            {completedVisitItems}/{workspace.visitChecklist.length}
          </p>
          <p className="text-[10px] uppercase tracking-wider text-white/40">Visit checks</p>
        </div>
        <div className="col-span-2 rounded-lg border border-white/10 bg-black/20 p-3">
          <p className="text-sm text-white/65">
            Shared notes are visible to the family workspace. Private notes remain separated by
            role.
          </p>
        </div>
      </div>

      <WorkspaceSection
        eyebrow="Step 1"
        title="Priorities and concerns"
        detail="Capture what matters before highlights, rankings, or emotion take over."
        defaultOpen
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <label className="block text-sm text-white/60">
            Athlete priorities
            <HydrationSafeTextarea
              className={fieldClassName}
              rows={4}
              value={workspace.athletePriorities}
              disabled={actor === "guardian"}
              placeholder="Playing opportunity, academic goals, development environment…"
              onValue={(athletePriorities) =>
                setWorkspace((current) => ({
                  ...current,
                  athletePriorities,
                }))
              }
            />
            {actor === "guardian" ? (
              <span className="mt-1 block text-xs text-white/35">
                Athlete-owned field. Read-only in the guardian workspace.
              </span>
            ) : null}
          </label>

          <label className="block text-sm text-white/60">
            Parent or guardian priorities
            <HydrationSafeTextarea
              className={fieldClassName}
              rows={4}
              value={workspace.parentPriorities}
              disabled={actor === "athlete"}
              placeholder="Cost, support, distance, academics, safety…"
              onValue={(parentPriorities) =>
                setWorkspace((current) => ({
                  ...current,
                  parentPriorities,
                }))
              }
            />
            {actor === "athlete" ? (
              <span className="mt-1 block text-xs text-white/35">
                Guardian-owned field. Read-only in the athlete workspace.
              </span>
            ) : null}
          </label>
        </div>

        <label className="block text-sm text-white/60">
          Shared notes
          <HydrationSafeTextarea
            className={fieldClassName}
            rows={4}
            value={workspace.sharedNotes}
            placeholder="What does the family agree on? What needs another conversation?"
            onValue={(sharedNotes) =>
              setWorkspace((current) => ({ ...current, sharedNotes }))
            }
          />
        </label>

        <div className="grid gap-4 lg:grid-cols-2">
          {actor === "athlete" ? (
            <label className="block text-sm text-white/60">
              Private athlete notes
              <HydrationSafeTextarea
                className={fieldClassName}
                rows={4}
                value={workspace.athletePrivateNotes}
                placeholder="Private thoughts for your athlete workspace"
                onValue={(athletePrivateNotes) =>
                  setWorkspace((current) => ({
                    ...current,
                    athletePrivateNotes,
                  }))
                }
              />
            </label>
          ) : (
            <label className="block text-sm text-white/60">
              Private guardian notes
              <HydrationSafeTextarea
                className={fieldClassName}
                rows={4}
                value={workspace.guardianPrivateNotes}
                placeholder="Private thoughts for your guardian workspace"
                onValue={(guardianPrivateNotes) =>
                  setWorkspace((current) => ({
                    ...current,
                    guardianPrivateNotes,
                  }))
                }
              />
            </label>
          )}

          <label className="block text-sm text-white/60">
            Unresolved concerns
            <HydrationSafeTextarea
              className={fieldClassName}
              rows={4}
              value={workspace.unresolvedConcerns}
              placeholder="What still needs proof, a visit, or a direct question?"
              onValue={(unresolvedConcerns) =>
                setWorkspace((current) => ({
                  ...current,
                  unresolvedConcerns,
                }))
              }
            />
          </label>
        </div>

        <button
          type="button"
          className={buttonClassName}
          disabled={saving}
          onClick={() =>
            void save({
              athletePriorities: workspace.athletePriorities,
              parentPriorities: workspace.parentPriorities,
              sharedNotes: workspace.sharedNotes,
              athletePrivateNotes: workspace.athletePrivateNotes,
              guardianPrivateNotes: workspace.guardianPrivateNotes,
              unresolvedConcerns: workspace.unresolvedConcerns,
            })
          }
        >
          {saving ? "Saving…" : "Save priorities"}
        </button>
      </WorkspaceSection>

      <WorkspaceSection
        eyebrow="Step 2"
        title="Visit checklist"
        detail="Turn a campus visit into evidence instead of a sales tour."
      >
        <ul className="grid gap-2 sm:grid-cols-2">
          {workspace.visitChecklist.map((item, index) => (
            <li key={item.id}>
              <label
                className={
                  "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition " +
                  (item.done
                    ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-100"
                    : "border-white/10 bg-black/15 text-white/65 hover:border-white/20")
                }
              >
                <input
                  type="checkbox"
                  className="h-11 w-11 shrink-0 accent-gold"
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
          className={buttonClassName}
          disabled={saving}
          onClick={() => void save({ visitChecklist: workspace.visitChecklist })}
        >
          {saving ? "Saving…" : "Save checklist"}
        </button>
      </WorkspaceSection>

      <WorkspaceSection
        eyebrow="Step 3"
        title="Questions to ask"
        detail="Prepare the conversations that expose fit, cost, expectations, and support."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          {FAMILY_QUESTION_GROUPS.map((group: FamilyQuestionGroup) => (
            <label key={group} className="block text-sm capitalize text-white/60">
              {group.replaceAll("_", " ")}
              <span className="mt-1 block text-xs normal-case leading-relaxed text-white/35">
                {FAMILY_QUESTION_TEMPLATES[group][0]}
              </span>
              <HydrationSafeTextarea
                className={fieldClassName}
                rows={3}
                value={workspace.questions[group]}
                placeholder="Add the questions your family wants answered"
                onValue={(next) =>
                  setWorkspace((current) => ({
                    ...current,
                    questions: { ...current.questions, [group]: next },
                  }))
                }
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          className={buttonClassName}
          disabled={saving}
          onClick={() => void save({ questions: workspace.questions })}
        >
          {saving ? "Saving…" : "Save questions"}
        </button>
      </WorkspaceSection>

      <WorkspaceSection
        eyebrow="Step 4"
        title="Family summary"
        detail="Create a parent- and coach-safe recap. Private notes are excluded."
      >
        <p className="text-sm leading-relaxed text-white/50">
          This summary organizes the family conversation. It does not predict admissions, offers,
          scholarships, roster spots, or NIL outcomes.
        </p>
        <button
          type="button"
          className={buttonClassName}
          disabled={saving}
          onClick={() => void save({}, true)}
        >
          {saving ? "Creating…" : "Create family summary"}
        </button>
        {summary ? (
          <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-black/25 p-4 font-sans text-sm leading-relaxed text-white/70">
            {summary}
          </pre>
        ) : null}
      </WorkspaceSection>

      {status ? (
        <p
          className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-white/60"
          role="status"
          aria-live="polite"
        >
          {status}
        </p>
      ) : null}
    </div>
  );
}
