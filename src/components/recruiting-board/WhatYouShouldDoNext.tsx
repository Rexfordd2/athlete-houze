import Link from "next/link";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  READY_TO_ACT_DISCLAIMER,
  type ReadyToActItem,
  type RecruitingPrimaryAction,
} from "@/lib/recruiting-board/decide-recruiting-next-action";
import { cn } from "@/lib/cn";

interface WhatYouShouldDoNextProps {
  action: RecruitingPrimaryAction;
  readyChecklist: ReadyToActItem[];
}

export function WhatYouShouldDoNext({
  action,
  readyChecklist,
}: WhatYouShouldDoNextProps) {
  return (
    <section className="space-y-4" aria-labelledby="what-you-should-do-next-heading">
      <GlassPanel
        className={cn(
          "space-y-4 border p-4",
          action.blocking
            ? "border-amber-500/30 bg-amber-500/5"
            : "border-gold/30 bg-gold/5",
        )}
      >
        <div className="space-y-1">
          <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
            Primary action
          </p>
          <h2
            id="what-you-should-do-next-heading"
            className="font-display text-xl text-white"
          >
            What You Should Do Next
          </h2>
        </div>

        <div className="space-y-2">
          <p className="text-base font-medium text-white">{action.title}</p>
          <p className="text-sm leading-relaxed text-white/85">{action.whyItMatters}</p>
          <div className="flex flex-wrap gap-3 text-xs text-muted">
            <span>Effort: {action.estimatedEffort}</span>
            <span>{action.blocking ? "Blocking" : "Non-blocking"}</span>
          </div>
        </div>

        <Link
          href={action.destinationRoute}
          className="inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 font-hud text-xs uppercase tracking-wider text-gold transition hover:bg-gold/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          {action.ctaLabel}
        </Link>
      </GlassPanel>

      <GlassPanel className="space-y-3 p-4">
        <div className="space-y-1">
          <p className="font-hud text-xs uppercase tracking-wider text-muted">
            Ready to act when
          </p>
          <p className="text-sm text-white/80">
            Use this checklist before outreach. It tracks preparation only.
          </p>
        </div>
        <ul className="space-y-2">
          {readyChecklist.map((item) => (
            <li
              key={item.id}
              className="flex items-start gap-2 text-sm text-white/85"
            >
              <span
                className={cn(
                  "mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border text-[10px]",
                  item.met
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                    : "border-white/15 bg-white/5 text-muted",
                )}
                aria-hidden
              >
                {item.met ? "✓" : ""}
              </span>
              <span>
                {item.label}
                <span className="sr-only">
                  {item.met ? " — met" : " — not yet met"}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs leading-relaxed text-muted">{READY_TO_ACT_DISCLAIMER}</p>
      </GlassPanel>
    </section>
  );
}
