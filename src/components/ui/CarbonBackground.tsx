import { cn } from "@/lib/cn";
import { ScanLines } from "@/components/ui/ScanLines";

interface CarbonBackgroundProps {
  children?: React.ReactNode;
  className?: string;
  showGrid?: boolean;
  showVignette?: boolean;
}

export function CarbonBackground({
  children,
  className,
  showGrid = true,
  showVignette = true,
}: CarbonBackgroundProps) {
  return (
    <div className={cn("relative overflow-hidden bg-carbon", className)}>
      <div className="carbon-fiber absolute inset-0 opacity-60" aria-hidden />
      {showGrid && <div className="grid-overlay absolute inset-0 opacity-40" aria-hidden />}
      {showVignette && <div className="vignette absolute inset-0" aria-hidden />}
      <ScanLines />
      <div className="relative z-20">{children}</div>
    </div>
  );
}
