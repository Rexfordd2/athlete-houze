import { cn } from "@/lib/cn";

interface GlassPanelProps {
  children: React.ReactNode;
  className?: string;
  accentColor?: string;
  id?: string;
}

export function GlassPanel({ children, className, accentColor, id }: GlassPanelProps) {
  return (
    <div
      id={id}
      className={cn("glass-hud hud-bracket rounded-sm p-4 sm:p-6", className)}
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
