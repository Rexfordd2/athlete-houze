"use client";

import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/cn";
import { slidePanel } from "./motion-presets";
import { IconChevronRight, IconX } from "./icons";

interface ExpandableDetailPanelProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

export function ExpandableDetailPanel({
  open,
  onClose,
  title,
  children,
}: ExpandableDetailPanelProps) {
  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.button
            type="button"
            aria-label="Close panel"
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="detail-panel-title"
            className="fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-white/10 bg-graphite shadow-2xl"
            variants={slidePanel}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <h2 id="detail-panel-title" className="font-display text-lg text-white">
                {title}
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="rounded-sm p-1 text-muted transition hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                aria-label="Close"
              >
                <IconX />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 text-sm leading-relaxed text-muted">
              {children}
            </div>
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}

interface LearnMoreButtonProps {
  onClick: () => void;
  label?: string;
  expanded?: boolean;
}

export function LearnMoreButton({
  onClick,
  label = "Learn more",
  expanded = false,
}: LearnMoreButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      className="inline-flex items-center gap-1 font-hud text-xs uppercase tracking-wider text-electric transition hover:text-gold-light focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60 rounded-sm"
    >
      {label}
      <IconChevronRight className={cn("transition", expanded && "rotate-90")} />
    </button>
  );
}

interface InspectButtonProps {
  className?: string;
  label?: string;
}

export function InspectButton({ className, label = "Inspect" }: InspectButtonProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-hud text-[9px] uppercase tracking-wider text-electric opacity-80 group-hover:opacity-100",
        className,
      )}
      aria-hidden
    >
      {label}
      <IconChevronRight className="h-3 w-3" />
    </span>
  );
}
