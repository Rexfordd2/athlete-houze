"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { loadActiveAthleteScope } from "@/lib/college-universe/research-saves-client";
import { isCoachReviewEnabledClient } from "@/lib/recruiting-board/coach-review-client";
import { recruitingBoardSupportsSport } from "@/lib/recruiting-board/sport-support";
import { cn } from "@/lib/cn";

const FITMAP_LINK = {
  href: "/dashboard/recruiting-fitmap",
  label: "Recruiting FitMap",
} as const;

/** These destinations act on a football board, so they are offered only to football athletes. */
const BOARD_LINKS = [
  { href: "/dashboard/recruiting-board", label: "Build board" },
  { href: "/dashboard/recruiting-board/board", label: "Best 25 Board" },
  { href: "/dashboard/recruiting-board/drafts", label: "Message Studio" },
  { href: "/dashboard/recruiting-board/plan", label: "Weekly Plan" },
] as const;

type BoardAccess = "loading" | "supported" | "unsupported";

/**
 * When the athlete lookup fails the board links stay available: the build API
 * refuses unsupported sports itself, and the other board pages act only on a
 * board that build already accepted.
 */
export function RecruitingBoardNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const reviewSessionMatch = pathname.match(/^\/dashboard\/recruiting-board\/review\/([^/]+)$/);
  const sessionId = searchParams.get("session") ?? reviewSessionMatch?.[1] ?? null;
  const coachReviewEnabled = isCoachReviewEnabledClient();

  const [sport, setSport] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void loadActiveAthleteScope().then((scope) => {
      if (!cancelled) setSport(scope.ok ? scope.primarySport : null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const access: BoardAccess =
    sport === undefined
      ? "loading"
      : recruitingBoardSupportsSport(sport)
        ? "supported"
        : "unsupported";

  const linkClassName = (active: boolean, coach = false) =>
    cn(
      "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-sm px-3 py-2 text-xs font-hud uppercase tracking-wider transition",
      active
        ? coach
          ? "bg-amber-500/20 text-amber-100"
          : "bg-gold/20 text-gold"
        : "bg-white/5 text-muted hover:bg-white/10 hover:text-white",
    );

  const withSession = (href: string) =>
    sessionId ? `${href}?session=${encodeURIComponent(sessionId)}` : href;

  const fitmapActive =
    pathname === "/dashboard/fitmap" ||
    pathname.startsWith("/dashboard/fitmap/") ||
    pathname === FITMAP_LINK.href ||
    pathname.startsWith(`${FITMAP_LINK.href}/`);

  return (
    <nav
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
      aria-label="Recruiting board sections"
      aria-busy={access === "loading" ? true : undefined}
      data-board-access={access}
    >
      <Link
        href={withSession(FITMAP_LINK.href)}
        prefetch={false}
        aria-current={fitmapActive ? "page" : undefined}
        className={linkClassName(fitmapActive)}
      >
        {FITMAP_LINK.label}
      </Link>
      {access === "supported" &&
        BOARD_LINKS.map((link) => {
          const active = pathname === link.href;
          return (
            <Link
              key={link.href}
              href={withSession(link.href)}
              prefetch={false}
              aria-current={active ? "page" : undefined}
              className={linkClassName(active)}
            >
              {link.label}
            </Link>
          );
        })}
      {access === "supported" && coachReviewEnabled && sessionId && (
        <Link
          href={`/dashboard/recruiting-board/review/${encodeURIComponent(sessionId)}`}
          prefetch={false}
          aria-current={
            pathname.startsWith("/dashboard/recruiting-board/review") ? "page" : undefined
          }
          className={linkClassName(pathname.startsWith("/dashboard/recruiting-board/review"), true)}
        >
          Coach review
        </Link>
      )}
      {access === "unsupported" && (
        <p
          className="self-center text-xs text-muted"
          data-testid="recruiting-board-nav-sport-unsupported"
        >
          Board, messages and weekly plan are football-only for now.
        </p>
      )}
    </nav>
  );
}
