"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  ATHLETE_TOOL_NAV_LIVE,
  ATHLETE_UTILITY_NAV,
  athleteNavHref,
  isAthleteNavPathActive,
  type AthleteNavItem,
} from "@/lib/athlete-houze/athlete-nav";
import { normalizeRecruitingSessionId } from "@/lib/recruiting-board/session-id";
import { cn } from "@/lib/cn";

/**
 * Read the board session selector from the current URL without pulling in the
 * `useSearchParams` Suspense boundary. The Best 25 document GET has to stay
 * inside the Worker CPU budget, so navigation on that route must not add a
 * search-params boundary or any prefetch.
 *
 * Only a validated UUID selector is forwarded — never a token, athlete id, or
 * `new=1`.
 */
function subscribeToHistory(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

function readLocationSearch(): string {
  return window.location.search;
}

function useSessionSelector(): string | null {
  // A client navigation re-renders on pathname change, which re-reads the
  // snapshot below; popstate covers browser back and forward.
  usePathname();
  const search = useSyncExternalStore(
    subscribeToHistory,
    readLocationSearch,
    () => "",
  );

  return normalizeRecruitingSessionId(new URLSearchParams(search).get("session"));
}

function toolLinkClass(active: boolean): string {
  return cn(
    "flex min-h-11 items-center gap-3 rounded-sm border px-3 py-2 text-sm transition",
    "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
    active
      ? "border-gold/40 bg-gold/15 text-gold"
      : "border-transparent text-white/80 hover:border-white/15 hover:bg-white/[0.06] hover:text-white",
  );
}

function ToolLink({
  item,
  sessionId,
  pathname,
  onNavigate,
}: {
  item: AthleteNavItem;
  sessionId: string | null;
  pathname: string;
  onNavigate?: () => void;
}) {
  const active = isAthleteNavPathActive(item, pathname);
  return (
    <Link
      href={athleteNavHref(item, sessionId)}
      prefetch={false}
      aria-current={active ? "page" : undefined}
      className={toolLinkClass(active)}
      onClick={onNavigate}
    >
      <span
        aria-hidden
        className={cn(
          "h-4 w-0.5 shrink-0 rounded-full",
          active ? "bg-gold" : "bg-white/20",
        )}
      />
      <span className="truncate">{item.label}</span>
    </Link>
  );
}

/**
 * Persistent labeled tool rail. Rendered on wide viewports only; narrow
 * viewports use the drawer with the same registry.
 */
export function AthleteToolSidebar() {
  const pathname = usePathname();
  const sessionId = useSessionSelector();

  return (
    <nav
      aria-label="Athlete tools"
      className="hidden w-56 shrink-0 py-6 lg:block"
      data-athlete-tool-sidebar="true"
    >
      <div className="sticky top-24 space-y-6">
        <ul className="space-y-1">
          {ATHLETE_TOOL_NAV_LIVE.map((item) => (
            <li key={item.id}>
              <ToolLink item={item} sessionId={sessionId} pathname={pathname} />
            </li>
          ))}
        </ul>
        <div className="space-y-1 border-t border-white/10 pt-4">
          <p className="px-3 font-hud text-[10px] uppercase tracking-[0.22em] text-muted">
            Account
          </p>
          <ul className="space-y-1">
            {ATHLETE_UTILITY_NAV.map((item) => (
              <li key={item.id}>
                <ToolLink item={item} sessionId={sessionId} pathname={pathname} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </nav>
  );
}

/**
 * Compact drawer for narrow viewports. Same registry as the sidebar, so the
 * two cannot drift and there is no second overlapping menu.
 *
 * `allBreakpoints` is for the Best 25 document, which renders minimal chrome
 * with no sidebar: there the drawer is the only tool menu at every width.
 */
export function AthleteToolDrawer({
  allBreakpoints = false,
}: {
  allBreakpoints?: boolean;
}) {
  const pathname = usePathname();
  const sessionId = useSessionSelector();
  // Keyed by pathname so a route change closes the drawer during render,
  // without an effect and without stealing focus from the new page.
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const open = openForPath === pathname;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const setOpen = useCallback(
    (next: boolean) => setOpenForPath(next ? pathname : null),
    [pathname],
  );

  const closeDrawer = useCallback(() => {
    setOpenForPath(null);
    buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const focusables = () => {
      const items: HTMLElement[] = [];
      if (buttonRef.current) items.push(buttonRef.current);
      panelRef.current
        ?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")
        .forEach((el) => items.push(el));
      return items;
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDrawer();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    panelRef.current?.querySelector<HTMLElement>("a[href]")?.focus();
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open, closeDrawer]);

  return (
    <nav
      aria-label="Athlete tools"
      className={allBreakpoints ? undefined : "lg:hidden"}
    >
      <button
        ref={buttonRef}
        type="button"
        className="relative z-50 glass-hud flex h-11 w-11 items-center justify-center text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        aria-label={open ? "Close tools menu" : "Open tools menu"}
        onClick={() => setOpen(!open)}
      >
        <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden>
          {open ? (
            <path
              d="M1 1l16 12M17 1L1 13"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          ) : (
            <>
              <path d="M0 1h18" stroke="currentColor" strokeWidth="1.5" />
              <path d="M0 7h18" stroke="currentColor" strokeWidth="1.5" />
              <path d="M0 13h18" stroke="currentColor" strokeWidth="1.5" />
            </>
          )}
        </svg>
      </button>

      {/*
        Portalled to `document.body` on purpose. The header this button sits in
        is `backdrop-blur`, which makes it the containing block for `fixed`
        descendants — left in place the overlay sizes to the header, not the
        viewport, and the panel collapses to roughly one visible row.
      */}
      {open
        ? createPortal(
            <div
              className="fixed inset-0 z-30 bg-black/70 backdrop-blur-sm"
              onClick={closeDrawer}
            >
              <div
                ref={panelRef}
                id={panelId}
                role="dialog"
                aria-modal="true"
                aria-label="Athlete tools"
                className="absolute top-0 right-0 flex h-full w-[min(100%,20rem)] flex-col gap-5 overflow-y-auto border-l border-white/10 bg-carbon/95 p-5 pt-20"
                onClick={(event) => event.stopPropagation()}
              >
                <ul className="space-y-1">
                  {ATHLETE_TOOL_NAV_LIVE.map((item) => (
                    <li key={item.id}>
                      <ToolLink
                        item={item}
                        sessionId={sessionId}
                        pathname={pathname}
                        onNavigate={() => setOpen(false)}
                      />
                      {item.detail ? (
                        <p className="px-6 pt-0.5 pb-1 text-xs leading-snug text-muted">
                          {item.detail}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <div className="space-y-1 border-t border-white/10 pt-4">
                  <p className="px-3 font-hud text-[10px] uppercase tracking-[0.22em] text-muted">
                    Account
                  </p>
                  <ul className="space-y-1">
                    {ATHLETE_UTILITY_NAV.map((item) => (
                      <li key={item.id}>
                        <ToolLink
                          item={item}
                          sessionId={sessionId}
                          pathname={pathname}
                          onNavigate={() => setOpen(false)}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </nav>
  );
}
