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
  ATHLETE_UTILITY_NAV,
  athleteNavHref,
  isAthleteNavPathActive,
  projectAthleteTools,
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
 * Destinations this viewer may open.
 *
 * `allowedToolIds` is the server's authorized projection. Passing null means
 * no projection was resolved on a regular dashboard surface, and the live
 * list shows because the page guards fail closed. The Best 25 document never
 * passes null: it starts empty while the authorized menu hydrates.
 */
export interface AthleteToolNavProps {
  allowedToolIds?: readonly string[] | null;
  /**
   * True while an authorized menu is still loading. Empty `allowedToolIds`
   * then means "not ready", not "this viewer may open nothing".
   */
  navPending?: boolean;
}

/**
 * Persistent labeled tool rail. Rendered on wide viewports only; narrow
 * viewports use the drawer with the same registry.
 */
export function AthleteToolSidebar({
  allowedToolIds = null,
}: AthleteToolNavProps) {
  const pathname = usePathname();
  const sessionId = useSessionSelector();
  const tools = projectAthleteTools(allowedToolIds);

  return (
    <nav
      aria-label="Athlete tools"
      className="hidden w-56 shrink-0 py-6 lg:block"
      data-athlete-tool-sidebar="true"
    >
      <div className="sticky top-24 space-y-6">
        <ul className="space-y-1">
          {tools.map((item) => (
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
 * Make everything outside the drawer non-interactive while it is open.
 *
 * The overlay is portalled to `document.body`, so the background is the set
 * of sibling elements React does not own here. `inert` is what actually
 * removes them from tab order, pointer input, and the accessibility tree — a
 * focus trap alone leaves background controls reachable by pointer and by
 * screen reader cursor. Returns a function restoring each element's prior
 * state.
 */
function setBackgroundInert(except: HTMLElement): () => void {
  const siblings = Array.from(document.body.children).filter(
    (node): node is HTMLElement => node instanceof HTMLElement && node !== except,
  );
  const previous = siblings.map((el) => el.hasAttribute("inert"));
  siblings.forEach((el) => el.setAttribute("inert", ""));
  return () => {
    siblings.forEach((el, index) => {
      if (!previous[index]) el.removeAttribute("inert");
    });
  };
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
  allowedToolIds = null,
  navPending = false,
}: AthleteToolNavProps & {
  allBreakpoints?: boolean;
}) {
  const pathname = usePathname();
  const sessionId = useSessionSelector();
  const tools = projectAthleteTools(allowedToolIds);
  // Keyed by pathname so a route change closes the drawer during render,
  // without an effect and without stealing focus from the new page.
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const open = openForPath === pathname;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  /** Set by a dismissal, cleared by a navigation, which owns its own focus. */
  const returnFocusRef = useRef(false);
  const panelId = useId();

  const setOpen = useCallback(
    (next: boolean) => setOpenForPath(next ? pathname : null),
    [pathname],
  );

  /*
   * Dismissing the dialog asks for focus back on the trigger, but does not
   * move it here: the trigger sits in the background this dialog marks
   * `inert`, and an inert element cannot take focus. The teardown below lifts
   * `inert` first and then focuses, which is the only order that works.
   */
  const closeDrawer = useCallback(() => {
    returnFocusRef.current = true;
    setOpenForPath(null);
  }, []);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!open || !overlay) return;

    /*
     * Focus is contained to the dialog itself. The opening trigger lives in
     * the header, outside the dialog, so including it in the cycle let Tab
     * walk out of the modal — the close control below is inside the dialog
     * precisely so the cycle never has to leave it.
     */
    const focusables = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          "a[href], button:not([disabled])",
        ) ?? [],
      );

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDrawer();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      // Focus outside the dialog (or on the trigger) re-enters at an edge.
      if (!panelRef.current?.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const previousOverflow = document.body.style.overflow;
    // The trigger is rendered unconditionally, so the node teardown restores
    // focus to is the same one that opened the dialog.
    const trigger = buttonRef.current;
    document.body.style.overflow = "hidden";
    const restoreInert = setBackgroundInert(overlay);
    window.addEventListener("keydown", onKey);
    // Focus the close control: it is the first thing inside the dialog, so
    // the cycle starts and stays within the modal.
    panelRef.current?.querySelector<HTMLElement>("button")?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      restoreInert();
      window.removeEventListener("keydown", onKey);
      if (returnFocusRef.current) {
        returnFocusRef.current = false;
        trigger?.focus();
      }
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
        Portalled to `document.body`. The header this button sits in is
        `backdrop-blur`, which makes it the containing block for `fixed`
        descendants — left in place the overlay sizes to the header, not the
        viewport, and the panel collapses to roughly one visible row. Being a
        direct child of body is also what lets the remaining siblings be
        marked inert while the dialog is open.
      */}
      {open
        ? createPortal(
            <div
              ref={overlayRef}
              className="fixed inset-0 z-30 bg-black/70 backdrop-blur-sm"
              onClick={closeDrawer}
            >
              <div
                ref={panelRef}
                id={panelId}
                role="dialog"
                aria-modal="true"
                aria-label="Athlete tools"
                className="absolute top-0 right-0 flex h-full w-[min(100%,20rem)] flex-col gap-4 overflow-y-auto border-l border-white/10 bg-carbon/95 p-4"
                onClick={(event) => event.stopPropagation()}
              >
                {/*
                  A close control inside the dialog. At 320px the panel is the
                  full viewport width, so there is no backdrop left to tap —
                  without this there is no visible way out of the modal.
                */}
                <div className="flex items-center justify-between gap-3">
                  <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-muted">
                    Tools
                  </p>
                  <button
                    type="button"
                    onClick={closeDrawer}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-sm border border-white/15 text-white transition hover:border-gold/40 hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                      <path
                        d="M1 1l12 12M13 1L1 13"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="sr-only">Close tools menu</span>
                  </button>
                </div>

                {navPending ? (
                  <p
                    className="px-3 py-2 text-sm text-muted"
                    data-nav-pending="true"
                  >
                    Loading the tools you can open…
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {tools.map((item) => (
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
                )}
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
