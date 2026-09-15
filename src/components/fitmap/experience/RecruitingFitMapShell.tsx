"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { SafetyBanner } from "@/components/recruiting-board/SafetyBanner";
import { cn } from "@/lib/cn";
import { FITMAP_DISCLAIMER } from "@/lib/fitmap/copy";
import {
  FITMAP_COLLEGES_PATH,
  FITMAP_COMPARE_PATH,
  FITMAP_IDENTITY_PATH,
  FITMAP_SHORTLIST_PATH,
  RECRUITING_FITMAP_PATH,
  withFitMapSession,
} from "@/lib/fitmap/experience/paths";

/*
 * Explore is reachable at the FitMap root and at /colleges, so it owns both
 * prefixes. Nested program and institution pages stay under Explore.
 */
const SUBNAV = [
  {
    id: "explore",
    href: RECRUITING_FITMAP_PATH,
    label: "Explore",
    prefixes: [FITMAP_COLLEGES_PATH, `${RECRUITING_FITMAP_PATH}/programs`],
  },
  {
    id: "identity",
    href: FITMAP_IDENTITY_PATH,
    label: "Identity",
    prefixes: [FITMAP_IDENTITY_PATH],
  },
  {
    id: "shortlist",
    href: FITMAP_SHORTLIST_PATH,
    label: "Shortlist",
    prefixes: [FITMAP_SHORTLIST_PATH],
  },
  {
    id: "compare",
    href: FITMAP_COMPARE_PATH,
    label: "Compare",
    prefixes: [FITMAP_COMPARE_PATH],
  },
] as const;

export function RecruitingFitMapShell({
  children,
  sessionId,
}: {
  children: React.ReactNode;
  sessionId: string | null;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const session = sessionId ?? searchParams.get("session");

  return (
    <div className="space-y-4 overflow-x-hidden">
      <header
        className="flex flex-col gap-3 border-b border-white/10 pb-3 lg:flex-row lg:items-end lg:justify-between lg:gap-6"
        data-fitmap-header="true"
      >
        {/*
         * Intro is flex-1 min-w-0 so it uses leftover row space. The section
         * nav stays w-full while stacked, then lg:w-auto shrink-0 so it cannot
         * steal 100% of a desktop row and collapse the copy to one character.
         */}
        <div className="min-w-0 flex-1" data-fitmap-intro="true">
          <h1 className="font-display text-xl leading-tight text-white sm:text-2xl">
            Recruiting FitMap
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-white/60">
            Search programs, save serious options, and compare stored evidence. FitMap does not
            predict offers, scholarships, roster spots, or admissions outcomes.
          </p>
        </div>

        <nav
          className="flex w-full gap-1 overflow-x-auto rounded-sm border border-white/10 bg-black/25 p-1 lg:w-auto lg:max-w-none lg:shrink-0"
          aria-label="Recruiting FitMap sections"
          data-fitmap-subnav="true"
        >
          {SUBNAV.map((item) => {
            const active =
              pathname === item.href ||
              item.prefixes.some((prefix) => pathname.startsWith(prefix));
            return (
              <Link
                key={item.id}
                href={withFitMapSession(item.href, session)}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                data-fitmap-subnav-item={item.id}
                className={cn(
                  "flex min-h-11 shrink-0 items-center rounded-sm px-3 font-hud text-sm font-semibold uppercase tracking-[0.08em] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/70 sm:px-4",
                  active
                    ? "bg-electric/15 text-electric shadow-[inset_0_0_0_1px_rgba(0,180,255,0.28)]"
                    : "text-white/55 hover:bg-white/5 hover:text-white",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <SafetyBanner />

      <div className="min-w-0">{children}</div>

      <p className="max-w-4xl border-l border-white/15 pl-3 text-xs leading-relaxed text-white/45">
        {FITMAP_DISCLAIMER}
      </p>
    </div>
  );
}
