"use client";

import { useState, useTransition } from "react";
import { selectActiveAthleteAction } from "@/app/actions/select-active-athlete";
import type { WorkspaceAthleteOption } from "@/lib/athlete-houze/workspace-context-types";

/**
 * Who the workspace is currently working on.
 *
 * A parent linked to two children, or a coach linked to several athletes, had
 * no way to see or change which record the tools were reading — the selection
 * lived only in the gateway. Name plus role is shown always; the selector
 * appears only when there is genuinely more than one authorized athlete.
 *
 * The selection is applied server-side against stored relationships, then the
 * page is hard-navigated so every surface re-reads under the new athlete rather
 * than mixing one athlete's data with another's controls.
 */
export function ActiveAthleteBadge({
  athleteName,
  athleteId = null,
  viewerRoleLabel,
  athletes,
}: {
  athleteName: string | null;
  athleteId?: string | null;
  viewerRoleLabel: string | null;
  athletes: readonly WorkspaceAthleteOption[];
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!athleteName && athletes.length === 0) return null;

  const activeId =
    athletes.find((option) => option.isActive)?.athleteId ??
    athleteId ??
    undefined;

  if (athletes.length < 2) {
    return (
      <p
        className="truncate text-xs text-muted"
        data-active-athlete={athleteName ?? ""}
        data-active-athlete-id={activeId ?? ""}
      >
        <span className="text-white/80">{athleteName}</span>
        {viewerRoleLabel ? ` · ${viewerRoleLabel}` : ""}
      </p>
    );
  }

  return (
    <div className="min-w-0">
      <label
        htmlFor="active-athlete-select"
        className="sr-only"
      >
        Athlete this workspace is showing
      </label>
      <select
        id="active-athlete-select"
        value={activeId}
        disabled={pending}
        data-active-athlete={athleteName ?? ""}
        data-active-athlete-id={activeId ?? ""}
        className="min-h-11 max-w-[14rem] truncate rounded-sm border border-white/15 bg-black/40 px-2 text-xs text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-60"
        onChange={(event) => {
          const nextAthleteId = event.target.value;
          setError(null);
          startTransition(async () => {
            const result = await selectActiveAthleteAction({
              athleteId: nextAthleteId,
            });
            if (!result.success) {
              setError(result.error);
              return;
            }
            // Hard navigation so every surface reloads under the new athlete.
            // Soft refresh alone left stale badge props in Playwright runs.
            window.location.assign(
              `${window.location.pathname}${window.location.search}`,
            );
          });
        }}
      >
        {athletes.map((option) => (
          <option key={option.athleteId} value={option.athleteId}>
            {`${option.displayName} — ${option.relationshipLabel}`}
          </option>
        ))}
      </select>
      {error ? (
        <p role="alert" className="mt-1 text-xs text-rose-200">
          {error}
        </p>
      ) : null}
    </div>
  );
}
