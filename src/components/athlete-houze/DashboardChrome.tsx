"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AHMonogram } from "@/components/brand/Logo";
import { DashboardHeader } from "@/components/athlete-houze/DashboardHeader";
import {
  AthleteToolDrawer,
  AthleteToolSidebar,
} from "@/components/athlete-houze/AthleteToolNav";
import type { WorkspaceContext } from "@/lib/athlete-houze/workspace-context-types";

/**
 * Board document GET must stay under the Worker CPU budget, including when a
 * heavy `/dashboard` RSC is still running on the same isolate.
 *
 * For `/dashboard/recruiting-board/board` only: render a minimal chrome shell
 * — no tool sidebar, no `useSearchParams` Suspense boundary, no link
 * prefetching. The tool drawer reads the session selector from the URL on open
 * instead, so every tool stays reachable at every width without adding work to
 * this document GET. Other dashboard routes keep the full header and sidebar.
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
          <p className="font-display text-lg text-white md:text-xl">
            Recruiting Board
          </p>
        </div>
        <AthleteToolDrawer allBreakpoints />
      </div>
    </header>
  );
}

export function isBoardDocumentPath(pathname: string | null): boolean {
  return pathname === "/dashboard/recruiting-board/board";
}

export function DashboardChrome({
  children,
  workspace = null,
}: {
  children: ReactNode;
  /**
   * Authorized shell projection from the layout. Null on the board document,
   * which skips resolution to protect its Worker CPU budget — the drawer there
   * falls back to the unprojected registry.
   */
  workspace?: WorkspaceContext | null;
}) {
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

  const allowedToolIds = workspace?.allowedToolIds ?? null;

  return (
    <div className="min-h-screen bg-carbon">
      <DashboardHeader workspace={workspace} />
      <div className="mx-auto flex w-full max-w-7xl gap-8 px-4 sm:px-6">
        <AthleteToolSidebar allowedToolIds={allowedToolIds} />
        <main className="min-w-0 flex-1 py-6">{children}</main>
      </div>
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
