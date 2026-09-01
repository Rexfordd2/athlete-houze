"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { isCoachReviewEnabledClient } from "@/lib/recruiting-board/coach-review-client";
import { cn } from "@/lib/cn";

const LINKS = [
  { href: "/dashboard/recruiting-board", label: "Start", sessionAware: true },
  { href: "/dashboard/recruiting-board/board", label: "Best 25 Board", sessionAware: true },
  { href: "/dashboard/recruiting-board/drafts", label: "Message Studio", sessionAware: true },
  { href: "/dashboard/recruiting-board/plan", label: "Weekly Plan", sessionAware: true },
  { href: "/dashboard/recruiting-fitmap", label: "Recruiting FitMap", sessionAware: true },
  { href: "/dashboard/intelligence", label: "Intelligence", sessionAware: false },
] as const;

export function RecruitingBoardNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const reviewSessionMatch = pathname.match(/^\/dashboard\/recruiting-board\/review\/([^/]+)$/);
  const sessionId = searchParams.get("session") ?? reviewSessionMatch?.[1] ?? null;
  const coachReviewEnabled = isCoachReviewEnabledClient();

  const linkClassName = (active: boolean, coach = false) =>
    cn(
      "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-sm px-3 py-2 text-xs font-hud uppercase tracking-wider transition",
      active
        ? coach
          ? "bg-amber-500/20 text-amber-100"
          : "bg-gold/20 text-gold"
        : "bg-white/5 text-muted hover:bg-white/10 hover:text-white",
    );

  return (
    <nav
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
      aria-label="Recruiting board sections"
    >
      {LINKS.map((link) => {
        const href =
          link.sessionAware && sessionId
            ? `${link.href}?session=${encodeURIComponent(sessionId)}`
            : link.href;
        const active =
          link.href === "/dashboard/intelligence"
            ? pathname.startsWith("/dashboard/intelligence")
            : link.href === "/dashboard/recruiting-fitmap"
              ? pathname === "/dashboard/fitmap" ||
                pathname.startsWith("/dashboard/fitmap/") ||
                pathname === "/dashboard/recruiting-fitmap" ||
                pathname.startsWith("/dashboard/recruiting-fitmap/")
              : pathname === link.href;
        return (
          <Link
            key={link.href}
            href={href}
            prefetch={false}
            className={linkClassName(active)}
          >
            {link.label}
          </Link>
        );
      })}
      {coachReviewEnabled && sessionId && (
        <Link
          href={`/dashboard/recruiting-board/review/${encodeURIComponent(sessionId)}`}
          prefetch={false}
          className={linkClassName(pathname.startsWith("/dashboard/recruiting-board/review"), true)}
        >
          Coach review
        </Link>
      )}
    </nav>
  );
}
