"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SignOutButton, UserButton } from "@clerk/nextjs";
import { AHMonogram } from "@/components/brand/Logo";
import { isClerkPublishableKeyConfigured } from "@/lib/auth/clerk-configured";
import { cn } from "@/lib/cn";
import { AthleteProductNav } from "./AthleteProductNav";

/** Matches AppClerkProvider — never mount Clerk UI without a publishable key. */
const CLERK_CONFIGURED = isClerkPublishableKeyConfigured();

const ROUTE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": {
    title: "Home",
    subtitle: "What to do next",
  },
  "/dashboard/profile": {
    title: "Profile",
    subtitle: "Your athlete profile",
  },
  "/dashboard/athlete-graph": {
    title: "Athlete Graph",
    subtitle: "Proof, relationships, and momentum",
  },
  "/dashboard/autopilot": {
    title: "Autopilot",
    subtitle: "Today’s plan and next actions",
  },
  "/dashboard/passport": {
    title: "Athlete Passport",
    subtitle: "Share-safe proof card",
  },
  "/dashboard/recruiting-board": {
    title: "Build your board",
    subtitle: "Create the list Recruiting FitMap uses",
  },
  "/dashboard/recruiting-board/board": {
    title: "Best 25 Board",
    subtitle: "Verify every source link before outreach",
  },
  "/dashboard/recruiting-board/drafts": {
    title: "Message Studio",
    subtitle: "Write, review, and copy one school message at a time",
  },
  "/dashboard/recruiting-board/plan": {
    title: "Weekly Plan",
    subtitle: "Simple steps for this week",
  },
  "/dashboard/fitmap": {
    title: "Recruiting FitMap",
    subtitle: "School-fit planning — not predictions",
  },
  "/dashboard/recruiting-fitmap": {
    title: "Recruiting FitMap",
    subtitle: "School-fit planning — not predictions",
  },
  "/dashboard/recruiting-fitmap/compare": {
    title: "Compare programs",
    subtitle: "Factor-level comparison of up to three programs",
  },
  "/dashboard/recruiting-fitmap/shortlist": {
    title: "Recruiting FitMap shortlist",
    subtitle: "Keep, compare, and stage programs from your board",
  },
  "/dashboard/recruiting-fitmap/colleges": {
    title: "Explore colleges",
    subtitle: "Search the football program universe",
  },
  "/dashboard/journey": {
    title: "Athlete Journey",
    subtitle: "Floor · Gap · Edge · recruiting-linked decisions",
  },
  "/dashboard/progress": {
    title: "Progress",
    subtitle: "Recent recruiting and training activity",
  },
  "/dashboard/support-team": {
    title: "Support Team",
    subtitle: "Parents, coaches, and trainers on this athlete",
  },
  "/dashboard/setup": {
    title: "Setup",
    subtitle: "Create or connect your athlete profile",
  },
  "/dashboard/intelligence": {
    title: "Intelligence",
    subtitle: "Signals from your graph, plan, and recruiting work",
  },
  "/dashboard/proof-sprint": {
    title: "Proof Sprint",
    subtitle: "Guided beta deliverables and 14-day plan",
  },
  "/dashboard/proof-sprint-cases": {
    title: "Proof Sprint cases",
    subtitle: "Operator acceptance, review, and delivery",
  },
  "/dashboard/parent-summary": {
    title: "Parent summary",
    subtitle: "Authorized family snapshot — not a public link",
  },
  "/dashboard/settings": {
    title: "Settings",
    subtitle: "Account, privacy, and sign-out",
  },
  "/dashboard/access-denied": {
    title: "Access denied",
    subtitle: "This workspace is not available on this account",
  },
};

const DEFAULT_ROUTE = ROUTE_TITLES["/dashboard"]!;

export function DashboardHeader() {
  const pathname = usePathname();
  const route = pathname.startsWith("/dashboard/recruiting-fitmap/programs/")
    ? {
        title: "Program profile",
        subtitle: "Eight research views — missing facts stay unknown",
      }
    : pathname.startsWith("/dashboard/recruiting-fitmap/colleges/")
      ? {
          title: "College profile",
          subtitle: "Football program in the live college universe",
        }
    : (ROUTE_TITLES[pathname] ?? DEFAULT_ROUTE);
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
          <Link
            href="/"
            aria-label="Athlete Houze home"
            className="mt-0.5 h-8 w-8 shrink-0 focus-ring rounded-sm"
          >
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
        <div className="flex items-center gap-3">
          {pathname !== "/dashboard/setup" ? <AthleteProductNav /> : null}
          {CLERK_CONFIGURED ? (
            <div className="flex items-center gap-3">
              <UserButton />
              <SignOutButton redirectUrl="/football">
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center font-hud text-[10px] uppercase tracking-wider text-muted transition hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                >
                  Sign out
                </button>
              </SignOutButton>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
