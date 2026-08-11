import { cn } from "@/lib/cn";
import { MOCKUP_DISCLAIMER } from "@/lib/ecosystem";

interface MockupNoticeProps {
  variant?: "full" | "compact";
  className?: string;
}

export function MockupNotice({ variant = "full", className }: MockupNoticeProps) {
  if (variant === "compact") {
    return (
      <p
        className={cn(
          "font-hud text-[10px] tracking-[0.2em] text-gold/80 uppercase",
          className,
        )}
      >
        Future-State Mockup — Not a Live Workflow
      </p>
    );
  }

  return (
    <div
      className={cn(
        "rounded-sm border border-gold/30 bg-gold/5 px-4 py-3 text-center",
        className,
      )}
    >
      <p className="font-hud text-xs tracking-[0.25em] text-gold uppercase">
        {MOCKUP_DISCLAIMER}
      </p>
    </div>
  );
}
