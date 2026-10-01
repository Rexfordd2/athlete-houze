import { GlassPanel } from "@/components/ui/GlassPanel";
import type { NextRecruitingAction } from "@/lib/recruiting-board/next-recruiting-action";

interface WhatDoIDoNextProps {
  recommendation: NextRecruitingAction;
}

export function WhatDoIDoNext({ recommendation }: WhatDoIDoNextProps) {
  return (
    <GlassPanel className="border border-gold/30 bg-gold/5 p-4">
      <p className="font-hud text-xs uppercase tracking-wider text-gold">What do I do next?</p>
      <p className="mt-2 text-sm leading-relaxed text-white">{recommendation.message}</p>
    </GlassPanel>
  );
}
