"use client";

import { useMemo } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import {
  selectTop5ToVerify,
  type BoardTargetViewContext,
} from "@/lib/recruiting-board/target-board";
import { TopVerifyTargetCard } from "./TopVerifyTargetCard";

const TOP_VERIFY_HELPER_TEXT =
  "Start with these because they appear to have the cleanest path. Still verify every source before outreach.";

interface TopVerifySectionProps {
  boardItems: BoardTargetViewContext[];
  sessionId: string;
  onSourceOpened: (targetId: string) => void;
  onVerified: () => void;
}

export function TopVerifySection({
  boardItems,
  sessionId,
  onSourceOpened,
  onVerified,
}: TopVerifySectionProps) {
  const topTargets = useMemo(() => {
    const targets = boardItems.map((item) => item.target);
    return selectTop5ToVerify(targets);
  }, [boardItems]);

  const itemById = useMemo(
    () => new Map(boardItems.map((item) => [item.target.id, item])),
    [boardItems],
  );

  if (topTargets.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4">
      <div className="space-y-2">
        <h2 className="font-display text-xl text-white md:text-2xl">
          Start Here: Verify These 5 First
        </h2>
        <p className="max-w-3xl text-sm text-muted">{TOP_VERIFY_HELPER_TEXT}</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {topTargets.map((target, index) => {
          const context = itemById.get(target.id);
          if (!context) return null;

          return (
            <TopVerifyTargetCard
              key={target.id}
              target={target}
              displayRank={index + 1}
              sessionId={sessionId}
              verified={context.verified}
              sourceOpened={context.sourceOpened}
              onSourceOpened={() => onSourceOpened(target.id)}
              onVerified={onVerified}
            />
          );
        })}
      </div>

      {topTargets.length < 5 && (
        <GlassPanel>
          <p className="text-sm text-muted">
            Only {topTargets.length} clean target{topTargets.length === 1 ? "" : "s"} available
            right now. Review the full board below for the rest.
          </p>
        </GlassPanel>
      )}
    </section>
  );
}
