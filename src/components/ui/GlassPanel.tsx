import { cn } from "@/lib/cn";

interface GlassPanelProps {
  children: React.ReactNode;
  className?: string;
  accentColor?: string;
}

export function GlassPanel({ children, className, accentColor }: GlassPanelProps) {
  return (
    <div
      className={cn("glass-hud hud-bracket rounded-sm p-6", className)}
      style={
        accentColor
          ? { borderTopColor: accentColor, borderTopWidth: 2 }
          : undefined
      }
    >
      {children}
    </div>
  );
}
