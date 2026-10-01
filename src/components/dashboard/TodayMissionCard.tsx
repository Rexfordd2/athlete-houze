import { GlassPanel } from "@/components/ui/GlassPanel";

interface TodayMissionCardProps {
  title: string;
  body: string;
  why?: string;
}

export function TodayMissionCard({ title, body, why }: TodayMissionCardProps) {
  return (
    <GlassPanel accentColor="#c9a962">
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        {title}
      </p>
      <p className="mt-3 text-sm leading-relaxed text-white/90">{body}</p>
      {why ? (
        <p className="mt-2 text-xs leading-relaxed text-muted">{why}</p>
      ) : null}
    </GlassPanel>
  );
}
