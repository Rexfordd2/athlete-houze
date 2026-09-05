import { cn } from "@/lib/cn";

export type AthleteSurfaceKind =
  | "legal"
  | "empty"
  | "loading"
  | "forbidden"
  | "server-error";

const KIND_STYLES: Record<
  AthleteSurfaceKind,
  { frame: string; kicker: string; kickerLabel: string }
> = {
  legal: {
    frame: "border-gold/40 bg-gold/10",
    kicker: "text-gold",
    kickerLabel: "Privacy and Terms",
  },
  empty: {
    frame: "border-white/10 bg-white/[0.03]",
    kicker: "text-muted",
    kickerLabel: "Nothing here yet",
  },
  loading: {
    frame: "border-electric/25 bg-electric/5",
    kicker: "text-electric",
    kickerLabel: "Loading",
  },
  forbidden: {
    frame: "border-amber-500/40 bg-amber-950/40",
    kicker: "text-amber-200",
    kickerLabel: "Access denied",
  },
  "server-error": {
    frame: "border-rose-500/40 bg-rose-500/10",
    kicker: "text-rose-200",
    kickerLabel: "Temporary problem",
  },
};

export function AthleteSurfaceState({
  kind,
  title,
  body,
  children,
}: {
  kind: AthleteSurfaceKind;
  title: string;
  body: string;
  children?: React.ReactNode;
}) {
  const style = KIND_STYLES[kind];
  const headingId = `athlete-surface-${kind}`;
  return (
    <div
      data-surface-kind={kind}
      role={kind === "loading" || kind === "empty" ? "status" : "alert"}
      aria-busy={kind === "loading" ? true : undefined}
      aria-labelledby={headingId}
      className={cn(
        "mx-auto max-w-xl space-y-4 rounded-xl border p-6",
        style.frame,
      )}
    >
      <p className={cn("font-hud text-xs uppercase tracking-[0.2em]", style.kicker)}>
        {style.kickerLabel}
      </p>
      <h2 id={headingId} className="font-display text-2xl text-white">
        {title}
      </h2>
      <p className="text-sm text-muted">{body}</p>
      {children ? <div className="flex flex-wrap gap-3">{children}</div> : null}
    </div>
  );
}
