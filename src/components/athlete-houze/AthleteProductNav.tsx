"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import {
  ATHLETE_NAV_GROUPS,
  athleteNavHref,
  isAthleteNavPathActive,
} from "@/lib/athlete-houze/athlete-nav";
import { cn } from "@/lib/cn";

function AthleteProductNavMenu() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session")?.trim() || null;
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const open = openForPath === pathname;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const closeMenu = () => {
    setOpenForPath(null);
    buttonRef.current?.focus();
  };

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
        closeMenu();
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
    const firstLink = panelRef.current?.querySelector("a");
    firstLink?.focus();
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        className="relative z-50 glass-hud flex h-11 w-11 items-center justify-center text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        aria-expanded={open}
        aria-controls={menuId}
        aria-haspopup="dialog"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpenForPath(open ? null : pathname)}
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

      {open ? (
        <div
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-sm"
          onClick={closeMenu}
        >
          <div
            ref={panelRef}
            id={menuId}
            role="dialog"
            aria-modal="true"
            aria-label="Athlete Houze menu"
            className="absolute top-0 right-0 flex h-full w-[min(100%,20rem)] flex-col gap-4 overflow-y-auto border-l border-white/10 bg-carbon/95 p-6 pt-20"
            onClick={(event) => event.stopPropagation()}
          >
            {ATHLETE_NAV_GROUPS.map((group) => (
              <section key={group.id} className="space-y-2">
                <h2 className="font-hud text-[10px] uppercase tracking-[0.22em] text-gold">
                  {group.label}
                </h2>
                <ul className="space-y-1">
                  {group.items.map((item) => {
                    const href = athleteNavHref(item, sessionId);
                    const active = isAthleteNavPathActive(item, pathname);
                    return (
                      <li key={item.id}>
                        <Link
                          href={href}
                          prefetch={false}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex min-h-11 items-center rounded-sm px-3 py-2 font-hud text-xs uppercase tracking-wider transition",
                            "focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60",
                            active
                              ? "bg-gold/20 text-gold"
                              : "bg-white/5 text-muted hover:bg-white/10 hover:text-white",
                          )}
                          onClick={() => setOpenForPath(null)}
                        >
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Authenticated hamburger — same control on desktop and mobile.
 * Lives in DashboardHeader; board document chrome stays minimal (CPU).
 */
export function AthleteProductNav() {
  return (
    <nav aria-label="Athlete product navigation">
      <Suspense
        fallback={
          <button
            type="button"
            className="glass-hud flex h-11 w-11 items-center justify-center text-white"
            aria-label="Open menu"
            disabled
          >
            <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden>
              <path d="M0 1h18" stroke="currentColor" strokeWidth="1.5" />
              <path d="M0 7h18" stroke="currentColor" strokeWidth="1.5" />
              <path d="M0 13h18" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        }
      >
        <AthleteProductNavMenu />
      </Suspense>
    </nav>
  );
}
