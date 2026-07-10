"use client";

import { GlowButton } from "@/components/ui/GlowButton";
import { cn } from "@/lib/cn";

interface NextBestActionBarProps {
  title?: string;
  hint?: string;
  actionLabel: string;
  onAction: () => void;
  disabled?: boolean;
  hidden?: boolean;
  className?: string;
}

export function NextBestActionBar({
  title = "Next best action",
  hint,
  actionLabel,
  onAction,
  disabled = false,
  hidden = false,
  className,
}: NextBestActionBarProps) {
  if (hidden) return null;

  return (
    <>
      <div
        aria-hidden
        className="h-[calc(4.75rem+env(safe-area-inset-bottom,0px))] shrink-0 md:hidden"
      />
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-carbon/95 backdrop-blur-md md:hidden",
          "pb-[env(safe-area-inset-bottom,0px)]",
          className,
        )}
      >
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="font-hud text-[10px] uppercase tracking-wider text-gold">{title}</p>
            {hint && (
              <p className="truncate text-xs text-muted" title={hint}>
                {hint}
              </p>
            )}
          </div>
          <GlowButton
            type="button"
            onClick={onAction}
            disabled={disabled}
            className="shrink-0 px-4 py-2.5 text-xs"
          >
            {actionLabel}
          </GlowButton>
        </div>
      </div>
    </>
  );
}
