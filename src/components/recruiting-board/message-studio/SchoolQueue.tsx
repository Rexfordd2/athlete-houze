"use client";

import { GlassPanel } from "@/components/ui/GlassPanel";
import { cn } from "@/lib/cn";
import {
  MESSAGE_STATUS_LABELS,
  type MessageStatus,
} from "@/lib/recruiting-board/message-studio/types";
import type { MessageQueueItem } from "@/lib/recruiting-board/message-studio/types";

const FILTERS: Array<{
  id: MessageStatus | "all" | "actionable" | "needs_attention";
  label: string;
}> = [
  { id: "all", label: "All" },
  { id: "actionable", label: "Ready path" },
  { id: "needs_attention", label: "Needs work" },
  { id: "writing", label: "Writing" },
  { id: "ready_to_copy", label: "Ready to copy" },
  { id: "copied", label: "Copied" },
];

const SAVED_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

/** UTC calendar date. A locale date follows different timezones on server and browser. */
export function formatSaved(iso: string | null): string {
  if (!iso) return "Not started";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Saved";
  return `Saved ${SAVED_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

interface SchoolQueueProps {
  items: MessageQueueItem[];
  selectedTargetId: string | null;
  search: string;
  statusFilter: MessageStatus | "all" | "actionable" | "needs_attention";
  loading?: boolean;
  onSearchChange: (value: string) => void;
  onFilterChange: (
    value: MessageStatus | "all" | "actionable" | "needs_attention",
  ) => void;
  onSelect: (targetId: string) => void;
}

export function SchoolQueue({
  items,
  selectedTargetId,
  search,
  statusFilter,
  loading,
  onSearchChange,
  onFilterChange,
  onSelect,
}: SchoolQueueProps) {
  return (
    <GlassPanel className="flex h-full min-h-0 flex-col space-y-3">
      <div>
        <h2 className="font-display text-lg text-white">Schools</h2>
        <p className="mt-1 text-xs text-muted">Pick one school. Work that message only.</p>
      </div>

      <label className="block space-y-1">
        <span className="sr-only">Search schools</span>
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search schools"
          className="min-h-11 w-full rounded-sm border border-white/15 bg-black/30 px-3 text-sm text-white outline-none focus:border-gold/40 focus-visible:ring-2 focus-visible:ring-gold/60"
        />
      </label>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onFilterChange(f.id)}
            className={cn(
              "min-h-11 rounded-sm px-2.5 text-[10px] font-hud uppercase tracking-wider transition",
              statusFilter === f.id
                ? "bg-gold/20 text-gold"
                : "bg-white/5 text-muted hover:bg-white/10 hover:text-white",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1" role="listbox" aria-label="School list">
        {loading && items.length === 0 ? (
          <li className="px-2 py-3 text-sm text-muted">Loading schools…</li>
        ) : null}
        {!loading && items.length === 0 ? (
          <li className="px-2 py-3 text-sm text-muted">No schools match this filter.</li>
        ) : null}
        {items.map((item) => {
          const selected = item.targetId === selectedTargetId;
          return (
            <li key={item.targetId}>
              <button
                type="button"
                role="option"
                aria-selected={selected}
                disabled={item.doNotUse}
                onClick={() => onSelect(item.targetId)}
                className={cn(
                  "w-full rounded-sm border px-3 py-2.5 text-left transition",
                  item.doNotUse && "cursor-not-allowed opacity-50",
                  selected
                    ? "border-gold/40 bg-gold/10"
                    : "border-transparent bg-white/[0.03] hover:border-white/10 hover:bg-white/[0.06]",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="break-words text-sm font-medium text-white">
                    {item.organizationName}
                  </span>
                  {item.isPracticeOnly && !item.doNotUse ? (
                    <span className="shrink-0 rounded-sm bg-amber-500/15 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-amber-100">
                      Practice
                    </span>
                  ) : null}
                  {item.doNotUse ? (
                    <span className="shrink-0 rounded-sm bg-red-500/15 px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-red-200">
                      Do not use
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-[11px] text-muted">
                  {item.level ? `${item.level} · ` : ""}
                  {item.contactReadinessLabel}
                </p>
                <p className="mt-0.5 text-[11px] text-white/70">
                  {MESSAGE_STATUS_LABELS[item.messageStatus]} · {formatSaved(item.lastSavedAt)}
                </p>
              </button>
            </li>
          );
        })}
      </ul>
    </GlassPanel>
  );
}
