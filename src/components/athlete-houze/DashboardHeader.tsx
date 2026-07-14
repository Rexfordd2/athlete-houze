"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AHMonogram } from "@/components/brand/Logo";
import { cn } from "@/lib/cn";
import { AthleteProductNav } from "./AthleteProductNav";

const ROUTE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": {
    title: "Overview",
    subtitle: "Athlete Graph · Momentum · Autopilot — live context",
  },
  "/dashboard/passport": {
    title: "Athlete Passport",
    subtitle: "Proof artifact · momentum ring · share-safe profile · Demo",
  },
  "/dashboard/recruiting-board": {
    title: "Recruiting Board",
    subtitle: "Build your weekly targets · verify links · copy drafts",
  },
  "/dashboard/recruiting-board/board": {
    title: "Best 25 Board",
    subtitle: "Verify every source link before outreach",
  },
  "/dashboard/recruiting-board/drafts": {
    title: "Draft Center",
    subtitle: "Copy and edit outreach messages yourself",
  },
  "/dashboard/recruiting-board/plan": {
    title: "Weekly Plan",
    subtitle: "Simple steps for this week",
  },
  "/dashboard/journey": {
    title: "Athlete Journey",
    subtitle: "Floor · Gap · Edge · Strategy Lab · recruiting-linked decisions",
  },
};

const DEFAULT_ROUTE = ROUTE_TITLES["/dashboard"]!;

export function DashboardHeader() {
  const pathname = usePathname();
  const route = ROUTE_TITLES[pathname] ?? DEFAULT_ROUTE;
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 transition-all duration-300",
        scrolled
          ? "border-b border-white/10 bg-carbon/95 shadow-[0_8px_32px_rgba(0,0,0,0.4)] backdrop-blur-xl"
          : "border-b border-white/10 bg-graphite/80 backdrop-blur-xl",
      )}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-start gap-3">
          <Link href="/" className="mt-0.5 h-8 w-8 shrink-0 focus-ring rounded-sm">
            <AHMonogram />
          </Link>
          <div>
            <p className="font-hud text-[9px] uppercase tracking-[0.25em] text-gold">
              Athlete Houze
            </p>
            <h1 className="font-display text-lg text-white md:text-xl">{route.title}</h1>
            <p className="mt-0.5 text-xs text-muted">{route.subtitle}</p>
          </div>
        </div>
        <AthleteProductNav />
      </div>
    </header>
  );
}
