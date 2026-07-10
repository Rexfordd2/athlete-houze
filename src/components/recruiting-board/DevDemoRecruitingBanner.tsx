import { GlassPanel } from "@/components/ui/GlassPanel";

export function DevDemoRecruitingBanner() {
  return (
    <GlassPanel className="border border-violet-500/30 bg-violet-500/5 p-4 text-sm text-violet-100">
      <p className="font-semibold text-violet-200">Dev demo board</p>
      <p className="mt-1 text-violet-100/90">
        Placeholder schools and copy only. Nothing is sent automatically, and no real
        coach contact details are included.
      </p>
    </GlassPanel>
  );
}
