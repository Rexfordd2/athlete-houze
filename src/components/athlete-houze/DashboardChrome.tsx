"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AHMonogram } from "@/components/brand/Logo";
import { DashboardHeader } from "@/components/athlete-houze/DashboardHeader";

/**
 * Board document GET must stay under the Worker CPU budget, including when a
 * heavy `/dashboard` RSC is still running on the same isolate.
 *
 * For `/dashboard/recruiting-board/board` only: render a minimal chrome shell
 * (no AthleteProductNav / searchParams Suspense). Other dashboard routes keep
 * the full header.
 */
function MinimalBoardDocumentHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-graphite/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          aria-label="Athlete Houze home"
          className="h-8 w-8 shrink-0 focus-ring rounded-sm"
          prefetch={false}
        >
          <AHMonogram />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="font-hud text-[9px] uppercase tracking-[0.25em] text-gold">
            Athlete Houze
          </p>
          <h1 className="font-display text-lg text-white md:text-xl">Best 25 Board</h1>
          <p className="mt-0.5 text-xs text-muted">
            Verify every source link before outreach
          </p>
        </div>
        <Link
          href="/dashboard"
          prefetch={false}
          className="hidden shrink-0 font-hud text-[10px] uppercase tracking-wider text-muted transition hover:text-gold sm:inline"
        >
          Home
        </Link>
      </div>
    </header>
  );
}

export function isBoardDocumentPath(pathname: string | null): boolean {
  return pathname === "/dashboard/recruiting-board/board";
}

export function DashboardChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const boardDocument = isBoardDocumentPath(pathname);

  if (boardDocument) {
    return (
      <div className="min-h-screen bg-carbon">
        <MinimalBoardDocumentHeader />
        <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-6">{children}</main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-carbon">
      <DashboardHeader />
      <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-6">{children}</main>
      <footer className="border-t border-white/10 bg-graphite/40">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-xs text-muted">Momentum, not magic.</p>
          <div className="flex flex-wrap gap-4 font-hud text-[10px] uppercase tracking-wider text-muted">
            <Link
              href="/privacy"
              prefetch={false}
              className="hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              prefetch={false}
              className="hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Terms
            </Link>
            <Link
              href="/privacy/request"
              prefetch={false}
              className="hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Data request
            </Link>
            <Link
              href="/dashboard/settings"
              prefetch={false}
              className="hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              Settings
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
