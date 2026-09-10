"use client";

import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface WorkspaceTabDefinition {
  id: string;
  label: string;
  /** Small count or status shown next to the label. Omit when unknown. */
  badge?: string | number | null;
}

/**
 * One accessible tab strip for the athlete tools.
 *
 * Roving tabindex with arrow / Home / End keys, so a keyboard user moves
 * between tabs with one Tab stop, and every control clears the 44px touch
 * target minimum.
 */
export function WorkspaceTabs({
  tabs,
  activeId,
  onSelect,
  label,
  idPrefix,
  className,
}: {
  tabs: readonly WorkspaceTabDefinition[];
  activeId: string;
  onSelect: (id: string) => void;
  label: string;
  idPrefix: string;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
      if (!keys.includes(event.key)) return;
      event.preventDefault();

      const current = tabs.findIndex((tab) => tab.id === activeId);
      const lastIndex = tabs.length - 1;
      let nextIndex = current;
      if (event.key === "ArrowLeft") nextIndex = current <= 0 ? lastIndex : current - 1;
      if (event.key === "ArrowRight") nextIndex = current >= lastIndex ? 0 : current + 1;
      if (event.key === "Home") nextIndex = 0;
      if (event.key === "End") nextIndex = lastIndex;

      const next = tabs[nextIndex];
      if (!next) return;
      onSelect(next.id);
      listRef.current
        ?.querySelector<HTMLButtonElement>(`#${idPrefix}-tab-${next.id}`)
        ?.focus();
    },
    [activeId, idPrefix, onSelect, tabs],
  );

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn(
        "flex flex-wrap items-center gap-1 border-b border-white/10",
        className,
      )}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            id={`${idPrefix}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`${idPrefix}-panel-${tab.id}`}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            className={cn(
              "-mb-px inline-flex min-h-11 items-center gap-2 border-b-2 px-3 py-2 text-sm transition",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
              active
                ? "border-gold text-gold"
                : "border-transparent text-muted hover:text-white",
            )}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && tab.badge !== null ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] leading-none",
                  active ? "bg-gold/20 text-gold" : "bg-white/10 text-muted",
                )}
              >
                {tab.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function WorkspaceTabPanel({
  id,
  idPrefix,
  active,
  children,
}: {
  id: string;
  idPrefix: string;
  active: boolean;
  children: ReactNode;
}) {
  if (!active) return null;
  return (
    <div
      role="tabpanel"
      id={`${idPrefix}-panel-${id}`}
      aria-labelledby={`${idPrefix}-tab-${id}`}
      tabIndex={0}
      className="pt-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40"
    >
      {children}
    </div>
  );
}

/**
 * Tab strip plus panels with the active tab held locally. Use this when the
 * tab selection does not need to live in the URL.
 */
export function TabbedWorkspace({
  tabs,
  label,
  idPrefix,
  defaultTabId,
  children,
  toolbar,
}: {
  tabs: readonly WorkspaceTabDefinition[];
  label: string;
  idPrefix: string;
  defaultTabId?: string;
  children: (activeId: string) => ReactNode;
  toolbar?: ReactNode;
}) {
  const fallbackId = tabs[0]?.id ?? "";
  const [activeId, setActiveId] = useState(defaultTabId ?? fallbackId);
  const resolvedId = tabs.some((tab) => tab.id === activeId) ? activeId : fallbackId;
  const generatedPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const prefix = idPrefix || generatedPrefix;

  return (
    <div className="space-y-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <WorkspaceTabs
          tabs={tabs}
          activeId={resolvedId}
          onSelect={setActiveId}
          label={label}
          idPrefix={prefix}
          className="flex-1"
        />
        {toolbar ? <div className="pb-2">{toolbar}</div> : null}
      </div>
      {/* Only the active panel's content is built, so hidden tabs cost nothing. */}
      {tabs
        .filter((tab) => tab.id === resolvedId)
        .map((tab) => (
          <WorkspaceTabPanel key={tab.id} id={tab.id} idPrefix={prefix} active>
            {children(tab.id)}
          </WorkspaceTabPanel>
        ))}
    </div>
  );
}
