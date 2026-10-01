import { GlassPanel } from "@/components/ui/GlassPanel";

export const DEMO_MUTATIONS_DISABLED_COPY =
  "Demo actions are disabled in this environment.";

interface DemoMutationNoticeProps {
  mutationsEnabled: boolean;
}

export function DemoMutationNotice({ mutationsEnabled }: DemoMutationNoticeProps) {
  if (mutationsEnabled) return null;

  return (
    <GlassPanel className="border-amber-500/20 bg-amber-500/5">
      <p className="text-sm text-amber-100">{DEMO_MUTATIONS_DISABLED_COPY}</p>
    </GlassPanel>
  );
}
