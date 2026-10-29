import type {
  DataLinkStatus,
  DataLinkTone,
  ProductAvailability,
} from "@/lib/athlete-houze/ecosystem-home";
import { cn } from "@/lib/cn";

const AVAILABILITY_STYLE: Record<ProductAvailability, string> = {
  Live: "border-emerald/40 bg-emerald/10 text-emerald",
  Beta: "border-electric/40 bg-electric/10 text-electric",
  Demo: "border-gold/40 bg-gold/10 text-gold",
  Planned: "border-white/20 bg-white/5 text-white/70",
};

export function AvailabilityBadge({ availability }: { availability: ProductAvailability }) {
  return (
    <span
      data-availability={availability}
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 font-hud text-[11px] font-semibold uppercase tracking-wider",
        AVAILABILITY_STYLE[availability],
      )}
    >
      {availability}
    </span>
  );
}

const TONE_DOT: Record<DataLinkTone, string> = {
  active: "bg-electric shadow-[0_0_8px_rgba(0,180,255,0.8)]",
  ready: "border border-gold bg-transparent",
  planned: "border border-dashed border-white/40 bg-transparent",
  link: "bg-white/50",
};

export function DataLinkDot({ tone, className }: { tone: DataLinkTone; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block h-2 w-2 shrink-0 rounded-full", TONE_DOT[tone], className)}
    />
  );
}

export function DataLinkBadge({ status }: { status: DataLinkStatus }) {
  return (
    <span
      data-data-link={status.tone}
      className="inline-flex items-center gap-1.5 font-hud text-xs font-semibold uppercase tracking-wider text-white/85"
    >
      <DataLinkDot tone={status.tone} />
      {status.label}
    </span>
  );
}
