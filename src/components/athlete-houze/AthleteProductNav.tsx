"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import {
  ATHLETE_PRODUCT_NAV,
  athleteNavHref,
} from "@/lib/athlete-houze/athlete-nav";
import { cn } from "@/lib/cn";

function AthleteProductNavLinks() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session")?.trim() || null;

  return (
    <>
      {ATHLETE_PRODUCT_NAV.map((item) => {
        const href = athleteNavHref(item, sessionId);
        const active =
          item.id === "overview"
            ? pathname === "/dashboard"
            : item.id === "weekly-plan"
              ? pathname === "/dashboard/recruiting-board/plan" ||
                pathname.startsWith("/dashboard/recruiting-board/plan/")
              : item.id === "recruiting-board"
                ? pathname === "/dashboard/recruiting-board" ||
                  pathname.startsWith("/dashboard/recruiting-board/board") ||
                  pathname.startsWith("/dashboard/recruiting-board/drafts") ||
                  pathname.startsWith("/dashboard/recruiting-board/review")
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

        return (
          <Link
            key={item.id}
            href={href}
            prefetch={false}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-sm px-3 py-2 text-xs font-hud uppercase tracking-wider transition",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
              active
                ? "bg-gold/20 text-gold"
                : "bg-white/5 text-muted hover:bg-white/10 hover:text-white",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

export function AthleteProductNav() {
  return (
    <nav
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden"
      aria-label="Athlete product navigation"
    >
      <Suspense
        fallback={
          <>
            {ATHLETE_PRODUCT_NAV.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                prefetch={false}
                className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-sm bg-white/5 px-3 py-2 text-xs font-hud uppercase tracking-wider text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              >
                {item.label}
              </Link>
            ))}
          </>
        }
      >
        <AthleteProductNavLinks />
      </Suspense>
    </nav>
  );
}
