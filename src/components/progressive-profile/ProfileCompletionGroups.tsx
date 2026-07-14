"use client";

import type { CompletionGroupStatus } from "@/lib/progressive-profile/types";
import { cn } from "@/lib/cn";

interface ProfileCompletionGroupsProps {
  groups: CompletionGroupStatus[];
  onSelectGroup?: (groupId: CompletionGroupStatus["id"]) => void;
  className?: string;
}

const TONE_CLASS: Record<CompletionGroupStatus["tone"], string> = {
  strong: "border-emerald-500/35 bg-emerald-500/10 text-emerald-100",
  building: "border-gold/35 bg-gold/10 text-gold",
  gap: "border-white/15 bg-black/20 text-muted",
};

/**
 * Outcome groups only — intentionally no global completion percentage.
 */
export function ProfileCompletionGroups({
  groups,
  onSelectGroup,
  className,
}: ProfileCompletionGroupsProps) {
  return (
    <section className={cn("space-y-2", className)} aria-label="Profile readiness groups">
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-muted">
        Profile readiness
      </p>
      <p className="text-xs text-muted">
        Grouped by useful outcomes — not a single completion score.
      </p>
      <ul className="flex flex-wrap gap-2">
        {groups.map((group) => {
          const content = (
            <>
              <span className="font-medium text-white">{group.label}</span>
              <span className="mt-0.5 block text-[11px] opacity-80">{group.summary}</span>
            </>
          );
          if (onSelectGroup) {
            return (
              <li key={group.id}>
                <button
                  type="button"
                  onClick={() => onSelectGroup(group.id)}
                  className={cn(
                    "min-h-11 max-w-[14rem] rounded-sm border px-3 py-2 text-left text-xs",
                    TONE_CLASS[group.tone],
                  )}
                >
                  {content}
                </button>
              </li>
            );
          }
          return (
            <li
              key={group.id}
              className={cn(
                "min-h-11 max-w-[14rem] rounded-sm border px-3 py-2 text-left text-xs",
                TONE_CLASS[group.tone],
              )}
            >
              {content}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
