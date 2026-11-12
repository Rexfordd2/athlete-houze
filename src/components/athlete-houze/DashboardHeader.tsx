"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SignOutButton, useClerk, UserButton } from "@clerk/nextjs";
import { AHMonogram } from "@/components/brand/Logo";
import { isClerkPublishableKeyConfigured } from "@/lib/auth/clerk-configured";
import { useHasHydrated } from "@/components/ui/HydrationSafeField";
import { athleteNavRouteTitle } from "@/lib/athlete-houze/athlete-nav";
import { recruitingCatalogNotice } from "@/lib/athlete-houze/customer-sports";
import type { WorkspaceContext } from "@/lib/athlete-houze/workspace-context-types";
import { cn } from "@/lib/cn";
import { ActiveAthleteBadge } from "./ActiveAthleteBadge";
import { AthleteToolDrawer } from "./AthleteToolNav";

/** Matches AppClerkProvider — never mount Clerk UI without a publishable key. */
const CLERK_CONFIGURED = isClerkPublishableKeyConfigured();

function HeaderSignOut() {
  const hydrated = useHasHydrated();
  const clerk = useClerk();
  // Clerk attaches its handler at hydration, before `loaded`. The disabled state
  // stays on the server snapshot until then, so a cached Clerk session cannot
  // change the button while React is hydrating.
  const canSignOut = hydrated && clerk.loaded && Boolean(clerk.session);
  return (
    <SignOutButton redirectUrl="/">
      <button
        type="button"
        disabled={!canSignOut}
        className="hidden min-h-11 items-center font-hud text-[10px] uppercase tracking-wider text-muted transition hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:cursor-wait disabled:opacity-60 sm:inline-flex"
      >
        Sign out
      </button>
    </SignOutButton>
  );
}

/**
 * Titles for nested workflows and utility routes. Primary tool titles come
 * from the shared registry via `athleteNavRouteTitle`, so the menu label and
 * the chrome title cannot drift.
 */
const NESTED_ROUTE_TITLES: Record<string, { title: string; subtitle: string }> = {
  "/dashboard/recruiting-board": {
    title: "Build your board",
    subtitle: "Create or resume the list your tools use",
  },
  "/dashboard/recruiting-board/drafts": {
    title: "Message Studio",
    subtitle: "Write, review, and copy one school message at a time",
  },
  "/dashboard/recruiting-board/plan": {
    title: "Weekly Plan",
    subtitle: "Simple steps for this week",
  },
  "/dashboard/recruiting-fitmap/compare": {
    title: "Compare programs",
    subtitle: "Factor-level comparison of up to three programs",
  },
  "/dashboard/recruiting-fitmap/shortlist": {
    title: "Shortlist",
    subtitle: "Keep, compare, and stage programs from your board",
  },
  "/dashboard/recruiting-fitmap/colleges": {
    title: "Explore colleges",
    subtitle: "Search the football program universe",
  },
  "/dashboard/profile": {
    title: "Profile",
    subtitle: "Now part of the Athlete Graph",
  },
  "/dashboard/progress": {
    title: "Progress",
    subtitle: "Now part of the Athlete Graph",
  },
  "/dashboard/parent-summary": {
    title: "Family summary",
    subtitle: "Authorized family snapshot — not a public link",
  },
  "/dashboard/journey": {
    title: "Athlete Journey",
    subtitle: "Floor · Gap · Edge · recruiting-linked decisions",
  },
  "/dashboard/setup": {
    title: "Setup",
    subtitle: "Create or connect your athlete profile",
  },
  "/dashboard/proof-sprint": {
    title: "Proof Sprint",
    subtitle: "Deliverables and 14-day plan for your case",
  },
  "/dashboard/proof-sprint-cases": {
    title: "Proof Sprint cases",
    subtitle: "Operator acceptance, review, and delivery",
  },
  "/dashboard/access-denied": {
    title: "Access denied",
    subtitle: "This workspace is not available on this account",
  },
};

const DEFAULT_ROUTE = { title: "Home", subtitle: "Your suggested next action" };

function resolveRouteTitle(
  pathname: string,
  primarySport: string | null,
): { title: string; subtitle: string } {
  const catalog = recruitingCatalogNotice(primarySport);
  if (pathname === "/dashboard/recruiting-fitmap/colleges") {
    return { title: "Explore colleges", subtitle: catalog };
  }
  const nested = NESTED_ROUTE_TITLES[pathname];
  if (nested) return nested;
  if (pathname.startsWith("/dashboard/recruiting-fitmap/programs/")) {
    return {
      title: "Program profile",
      subtitle: "Eight research views — missing facts stay unknown",
    };
  }
  if (pathname.startsWith("/dashboard/recruiting-fitmap/colleges/")) {
    return {
      title: "College profile",
      subtitle: catalog,
    };
  }
  return athleteNavRouteTitle(pathname) ?? DEFAULT_ROUTE;
}

export function DashboardHeader({
  workspace = null,
}: {
  workspace?: WorkspaceContext | null;
}) {
  const pathname = usePathname();
  const hydrated = useHasHydrated();
  const route = resolveRouteTitle(pathname, workspace?.primarySport ?? null);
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
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          aria-label="Athlete Houze home"
          className="-ml-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center focus-ring rounded-sm"
        >
          <span className="h-8 w-8">
            <AHMonogram />
          </span>
        </Link>
        {/*
          Chrome shows where you are. Each page owns its own H1, so this stays
          a label rather than a second competing heading.
        */}
        <div className="min-w-0 flex-1">
          <p className="font-hud text-[9px] uppercase tracking-[0.25em] text-gold">
            Athlete Houze
          </p>
          <p className="truncate font-display text-lg text-white md:text-xl">
            {route.title}
          </p>
        </div>
        {/*
          Which athlete the tools are reading. A guardian or coach linked to
          more than one gets a selector here; everyone else gets the name.
        */}
        {workspace ? (
          <div className="min-w-0 max-w-[40%] shrink">
            <ActiveAthleteBadge
              athleteName={workspace.activeAthleteName}
              athleteId={workspace.activeAthleteId}
              viewerRoleLabel={workspace.viewerRoleLabel}
              athletes={workspace.athletes}
            />
          </div>
        ) : null}
        <div className="flex shrink-0 items-center gap-3">
          {pathname !== "/dashboard/setup" ? (
            <AthleteToolDrawer
              allowedToolIds={workspace?.allowedToolIds ?? null}
            />
          ) : null}
          {CLERK_CONFIGURED ? (
            <>
              {hydrated ? (
                <UserButton
                  appearance={{
                    elements: {
                      userButtonTrigger: "h-11 w-11 min-h-11 min-w-11",
                      userButtonAvatarBox: "h-8 w-8",
                    },
                  }}
                />
              ) : (
                <span className="inline-block h-11 w-11" aria-hidden="true" />
              )}
              <HeaderSignOut />
            </>
          ) : null}
        </div>
      </div>
    </header>
  );
}
