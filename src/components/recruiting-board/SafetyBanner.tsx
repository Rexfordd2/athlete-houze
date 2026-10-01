import { RECRUITING_SAFETY_COPY } from "@/lib/recruiting-board/safety-gates";
import { GlassPanel } from "@/components/ui/GlassPanel";

export function SafetyBanner() {
  return (
    <GlassPanel className="border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-100">
      <p className="font-semibold text-amber-200">{RECRUITING_SAFETY_COPY.headline}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-amber-100/90">
        <li>{RECRUITING_SAFETY_COPY.verifyRule}</li>
        <li>{RECRUITING_SAFETY_COPY.draftRule}</li>
        <li>{RECRUITING_SAFETY_COPY.noGuarantee}</li>
      </ul>
    </GlassPanel>
  );
}
