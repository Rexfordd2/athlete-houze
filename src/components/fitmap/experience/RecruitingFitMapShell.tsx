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
  { href: RECRUITING_FITMAP_PATH, label: "Home" },
  { href: FITMAP_COLLEGES_PATH, label: "Browse All Colleges" },
  { href: FITMAP_SHORTLIST_PATH, label: "Shortlist" },
  { href: FITMAP_COMPARE_PATH, label: "Compare" },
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
    <div className="space-y-6 overflow-x-hidden">
      <RecruitingBoardNav />
      <div className="space-y-2 border-l-2 border-electric/70 pl-3">
        <p className="font-hud text-xs uppercase tracking-[0.2em] text-electric">
          Recruiting FitMap
        </p>
        <p className="max-w-3xl text-sm text-muted">
          Planning aid from your current Recruiting Board. No overall winner and no
          offer prediction.
        </p>
      </div>
      <SafetyBanner />
      <nav
        className="flex flex-wrap gap-2"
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
              className={cn(
                "inline-flex min-h-11 items-center rounded-sm px-3 py-2 font-hud text-xs uppercase tracking-wider focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60",
                active
                  ? "bg-electric/20 text-electric"
                  : "bg-white/5 text-muted hover:bg-white/10 hover:text-white",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <section aria-labelledby="fitmap-related-heading" className="space-y-2">
        <h2 id="fitmap-related-heading" className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
          Related Athlete Houze tools
        </h2>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {FITMAP_RELATED_LINKS.map((link) => (
            <li key={link.id}>
              <Link
                href={withFitMapSession(link.href, session)}
                prefetch={false}
                className="block min-h-11 rounded-sm border border-white/10 bg-black/20 px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
              >
                <p className="font-hud text-[10px] uppercase tracking-wider text-electric">
                  {link.label}
                </p>
                <p className="text-xs text-muted">{link.detail}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      {children}
      <p className="max-w-4xl text-xs leading-relaxed text-muted">{FITMAP_DISCLAIMER}</p>
    </div>
  );
}
