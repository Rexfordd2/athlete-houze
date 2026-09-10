import Link from "next/link";
import { cn } from "@/lib/cn";

export type SurfaceTabLink = {
  id: string;
  label: string;
  badge?: number | null;
};

/**
 * Link-driven tab row for server-rendered workspaces. Each tab is a real URL,
 * so a tab only loads the queries it needs, the selection survives a reload,
 * and the row works before hydration.
 *
 * These are links rather than ARIA tabs on purpose: the panel is a new
 * document, so `aria-current` is the accurate relationship.
 */
export function SurfaceTabLinks({
  label,
  tabs,
  activeId,
  hrefFor,
}: {
  label: string;
  tabs: readonly SurfaceTabLink[];
  activeId: string;
  hrefFor: (id: string) => string;
}) {
  return (
    <nav
      aria-label={label}
      className="flex flex-wrap gap-1 rounded-sm border border-white/10 bg-black/25 p-1"
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <Link
            key={tab.id}
            href={hrefFor(tab.id)}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-2 rounded-sm px-4 text-sm font-medium transition",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
              active
                ? "bg-gold/15 text-gold shadow-[inset_0_0_0_1px_rgba(212,175,55,0.28)]"
                : "text-white/60 hover:bg-white/5 hover:text-white",
            )}
          >
            {tab.label}
            {tab.badge ? (
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-white/70">
                {tab.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
