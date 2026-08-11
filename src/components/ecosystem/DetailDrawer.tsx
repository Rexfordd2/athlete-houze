"use client";

import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/cn";
import type { EcosystemModule } from "@/lib/ecosystem";
import type { VisualStakeholder } from "@/lib/ecosystem/visual-map-data";
import { moduleStatusToPhase } from "@/lib/ecosystem/visual-map-data";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export type DetailSelection =
  | { type: "module"; data: EcosystemModule }
  | { type: "stakeholder"; data: VisualStakeholder }
  | { type: "journey"; data: { label: string; summary: string; modules?: string[] } }
  | { type: "flow"; data: { label: string; summary: string; moduleIds?: string[] } }
  | null;

interface DetailDrawerProps {
  selection: DetailSelection;
  onClose: () => void;
}

export function DetailDrawer({ selection, onClose }: DetailDrawerProps) {
  const reduced = useReducedMotion();
  const titleId = "ecosystem-detail-title";

  const detailTitle =
    selection?.type === "module"
      ? selection.data.name
      : selection?.type === "stakeholder"
        ? selection.data.role
        : selection?.type === "journey" || selection?.type === "flow"
          ? selection.data.label
          : "";

  return (
    <AnimatePresence>
      {selection && (
        <>
          <motion.button
            type="button"
            aria-label="Close details"
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-graphite/95 shadow-2xl backdrop-blur-xl"
            initial={reduced ? false : { x: "100%" }}
            animate={{ x: 0 }}
            exit={reduced ? undefined : { x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <p className="font-hud text-[10px] tracking-[0.25em] text-gold uppercase">
                {selection.type === "module"
                  ? "Module"
                  : selection.type === "stakeholder"
                    ? "Stakeholder"
                    : selection.type === "journey"
                      ? "Journey Step"
                      : "Data Flow"}
              </p>
              <button
                type="button"
                onClick={onClose}
                className="rounded-sm border border-white/15 px-2 py-1 font-hud text-[10px] text-muted transition hover:border-white/30 hover:text-white"
                aria-label="Close"
              >
                Close
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5">
              <p id={titleId} className="sr-only">
                {detailTitle}
              </p>
              {selection.type === "module" && (
                <ModuleDetail module={selection.data} />
              )}
              {selection.type === "stakeholder" && (
                <StakeholderDetail stakeholder={selection.data} />
              )}
              {selection.type === "journey" && (
                <GenericDetail
                  title={selection.data.label}
                  summary={selection.data.summary}
                  tags={selection.data.modules}
                />
              )}
              {selection.type === "flow" && (
                <GenericDetail
                  title={selection.data.label}
                  summary={selection.data.summary}
                  tags={selection.data.moduleIds}
                />
              )}
            </div>

            <p className="border-t border-white/10 px-5 py-3 text-[10px] leading-relaxed text-muted">
              Future-state mockup — not all modules are live. Momentum, not magic.
            </p>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

function ModuleDetail({ module }: { module: EcosystemModule }) {
  const phase = moduleStatusToPhase(module.status);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl text-white">{module.name}</h2>
        {module.aliases?.length ? (
          <p className="mt-1 text-sm text-muted">{module.aliases.join(" · ")}</p>
        ) : null}
        <span
          className={cn(
            "mt-3 inline-block rounded-sm border px-2 py-0.5 font-hud text-[10px] tracking-wider uppercase",
            phase === "Now" && "border-emerald/40 bg-emerald/10 text-emerald",
            phase === "Near-Term" && "border-gold/40 bg-gold/10 text-gold-light",
            phase === "Future" && "border-electric/40 bg-electric/10 text-electric",
          )}
        >
          {phase}
        </span>
      </div>

      <p className="text-sm leading-relaxed text-white/85">{module.description}</p>

      <DetailBlock title="Stakeholders" items={module.users} />
      <DetailBlock title="Use cases" items={module.useCases} />
    </div>
  );
}

function StakeholderDetail({ stakeholder }: { stakeholder: VisualStakeholder }) {
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-gold/40 bg-gold/10 font-display text-xl text-gold">
          {stakeholder.icon}
        </div>
        <h2 className="font-display text-2xl text-white">{stakeholder.role}</h2>
      </div>

      <DetailField label="Entry point" value={stakeholder.entry} />
      <DetailField label="Key benefit" value={stakeholder.benefit} />
      <DetailBlock
        title="Connected modules"
        items={stakeholder.moduleIds.map((id) => id.replace(/-/g, " "))}
      />
    </div>
  );
}

function GenericDetail({
  title,
  summary,
  tags,
}: {
  title: string;
  summary: string;
  tags?: string[];
}) {
  return (
    <div className="space-y-4">
      <h2 className="font-display text-2xl text-white">{title}</h2>
      <p className="text-sm leading-relaxed text-white/85">{summary}</p>
      {tags?.length ? <DetailBlock title="Modules" items={tags} /> : null}
    </div>
  );
}

function DetailBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="mb-2 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
        {title}
      </p>
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={item} className="flex gap-2 text-sm text-muted">
            <span className="text-gold/70">·</span>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="mb-1 font-hud text-[10px] tracking-[0.2em] text-gold uppercase">
        {label}
      </p>
      <p className="text-sm text-muted">{value}</p>
    </div>
  );
}
