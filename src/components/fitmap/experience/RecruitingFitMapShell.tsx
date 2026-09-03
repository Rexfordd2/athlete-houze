"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { RecruitingBoardNav } from "@/components/recruiting-board/RecruitingBoardNav";
import { SafetyBanner } from "@/components/recruiting-board/SafetyBanner";
import { cn } from "@/lib/cn";
import { FITMAP_DISCLAIMER } from "@/lib/fitmap/copy";
import {
  FITMAP_COLLEGES_PATH,
  FITMAP_COMPARE_PATH,
  FITMAP_RELATED_LINKS,
  FITMAP_SHORTLIST_PATH,
  RECRUITING_FITMAP_PATH,
  withFitMapSession,
} from "@/lib/fitmap/experience/paths";

const SUBNAV = [
  { href: RECRUITING_FITMAP_PATH, step: "01", label: "Overview", detail: "See your next move" },
  { href: FITMAP_COLLEGES_PATH, step: "02", label: "Explore", detail: "Browse All Colleges" },
  { href: FITMAP_SHORTLIST_PATH, step: "03", label: "Shortlist", detail: "Sort your options" },
  { href: FITMAP_COMPARE_PATH, step: "04", label: "Compare", detail: "Review the evidence" },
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
    <div className="space-y-5 overflow-x-hidden">
      <RecruitingBoardNav />

      <header className="relative overflow-hidden rounded-lg border border-white/10 bg-gradient-to-br from-graphite via-graphite to-electric/[0.08] p-4 shadow-[0_18px_60px_rgba(0,0,0,0.22)] sm:p-6">
        <div className="pointer-events-none absolute inset-0 grid-overlay opacity-50" aria-hidden="true" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <p className="font-hud text-xs uppercase tracking-[0.22em] text-electric">
                Recruiting FitMap
              </p>
              <span className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-1 font-hud text-[10px] uppercase tracking-[0.16em] text-gold-light">
                Guided beta
              </span>
            </div>
            <h1 className="font-display text-2xl leading-tight text-white sm:text-3xl">
              Build a college list your family can explain.
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/65">
              Explore programs, save serious options, compare verified evidence, and decide what
              needs to happen next.
            </p>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-white/50">
            Planning support only. FitMap does not predict offers, scholarships, roster spots, or
            admissions outcomes.
          </p>
        </div>
      </header>

      <nav
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-4 sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
        aria-label="Recruiting FitMap sections"
      >
        {SUBNAV.map((item) => {
          const active =
            item.href === RECRUITING_FITMAP_PATH
              ? pathname === RECRUITING_FITMAP_PATH
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={withFitMapSession(item.href, session)}
              prefetch={false}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex min-h-[4.25rem] min-w-[10rem] items-center gap-3 rounded-lg border px-3 py-2.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/70 sm:min-w-0",
                active
                  ? "border-electric/45 bg-electric/15 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                  : "border-white/10 bg-white/[0.035] text-white/55 hover:border-white/20 hover:bg-white/[0.07] hover:text-white",
              )}
            >
              <span
                className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-full border font-hud text-xs",
                  active
                    ? "border-electric/60 bg-electric/20 text-electric"
                    : "border-white/15 text-white/40 group-hover:text-white/70",
                )}
              >
                {item.step}
              </span>
              <span className="min-w-0">
                <span className="block font-hud text-sm font-semibold uppercase tracking-[0.08em]">
                  {item.label}
                </span>
                <span className="block truncate text-xs text-white/45">{item.detail}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      <SafetyBanner />

      <div className="min-w-0">{children}</div>

      <details className="group rounded-lg border border-white/10 bg-white/[0.025]">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 font-hud text-xs uppercase tracking-[0.16em] text-white/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60 [&::-webkit-details-marker]:hidden">
          More Athlete Houze recruiting tools
          <span className="text-electric transition group-open:rotate-45" aria-hidden="true">
            +
          </span>
        </summary>
        <div className="grid grid-cols-1 gap-2 border-t border-white/10 p-3 sm:grid-cols-2 xl:grid-cols-3">
          {FITMAP_RELATED_LINKS.map((link) => (
            <Link
              key={link.id}
              href={withFitMapSession(link.href, session)}
              prefetch={false}
              className="rounded-md border border-white/10 bg-black/20 px-3 py-3 transition hover:border-electric/30 hover:bg-electric/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
            >
              <p className="font-hud text-xs uppercase tracking-wider text-electric">{link.label}</p>
              <p className="mt-1 text-xs leading-relaxed text-white/50">{link.detail}</p>
            </Link>
          ))}
        </div>
      </details>

      <p className="max-w-4xl border-l border-white/15 pl-3 text-xs leading-relaxed text-white/45">
        {FITMAP_DISCLAIMER}
      </p>
    </div>
  );
}
