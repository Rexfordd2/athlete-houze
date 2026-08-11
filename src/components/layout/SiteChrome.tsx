"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { AHMonogram } from "@/components/brand/Logo";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { GlowButton } from "@/components/ui/GlowButton";
import { cn } from "@/lib/cn";

const navLinks = [
  { href: "#ecosystem", label: "Platform" },
  { href: "#campus-map", label: "Campus" },
  { href: "#districts", label: "Campus Areas" },
  { href: "#investor", label: "Investors" },
];

export function SiteChrome() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <>
      <AnnouncementBar />
      <header
        className={cn(
          "fixed top-[5.75rem] right-0 left-0 z-50 flex items-center justify-between px-4 py-4 transition-colors duration-300 md:top-[4.75rem] md:px-8",
          scrolled && "border-b border-white/10 bg-carbon/80 backdrop-blur-xl",
        )}
      >
        <motion.a
          href="#top"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3"
          aria-label="Athlete Houze — back to top"
        >
          <div className="h-9 w-9">
            <AHMonogram />
          </div>
          <div className="hidden sm:block">
            <p className="font-display text-[10px] tracking-[0.25em] text-white">ATHLETE</p>
            <p className="font-display text-[10px] tracking-[0.35em] text-gold">HOUZE</p>
          </div>
        </motion.a>

        <motion.nav
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="flex items-center gap-4"
          aria-label="Primary"
        >
          {navLinks.slice(0, 3).map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="font-hud hidden text-xs tracking-widest text-muted uppercase transition-colors hover:text-white md:block"
            >
              {link.label}
            </a>
          ))}
          <PrefetchSafeLink
            href="/dashboard"
            className="font-hud hidden text-xs tracking-widest text-muted uppercase transition-colors hover:text-white md:block"
          >
            Dashboard
          </PrefetchSafeLink>
          <PrefetchSafeLink
            href="/recruiting-board"
            className="font-hud hidden text-xs tracking-widest text-muted uppercase transition-colors hover:text-white md:block"
          >
            Recruiting Board
          </PrefetchSafeLink>
          <a
            href="/investor-deck"
            className="font-hud hidden text-xs tracking-widest text-muted uppercase transition-colors hover:text-white md:block"
          >
            Investor Deck
          </a>
          <GlowButton
            href="#investor"
            variant="ghost"
            className="hidden !px-4 !py-2 !text-xs md:inline-flex"
          >
            Request Deck
          </GlowButton>

          <button
            type="button"
            className="glass-hud flex h-11 w-11 items-center justify-center text-white md:hidden"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="sr-only">{menuOpen ? "Close" : "Menu"}</span>
            <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden>
              {menuOpen ? (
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
        </motion.nav>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            id="mobile-nav"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm md:hidden"
            onClick={closeMenu}
          >
            <motion.nav
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="absolute top-0 right-0 flex h-full w-[min(100%,320px)] flex-col gap-2 border-l border-white/10 bg-carbon/95 p-6 pt-28"
              aria-label="Mobile"
              onClick={(e) => e.stopPropagation()}
            >
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={closeMenu}
                  className="glass-hud font-hud px-4 py-4 text-sm tracking-widest text-white uppercase transition-colors hover:border-gold/40"
                >
                  {link.label}
                </a>
              ))}
              <PrefetchSafeLink
                href="/recruiting-board"
                onClick={closeMenu}
                className="glass-hud font-hud px-4 py-4 text-sm tracking-widest text-white uppercase transition-colors hover:border-gold/40"
              >
                Recruiting Board
              </PrefetchSafeLink>
              <a
                href="/investor-deck"
                onClick={closeMenu}
                className="glass-hud border-gold/30 font-hud px-4 py-4 text-sm tracking-widest text-gold uppercase transition-colors hover:border-gold/50"
              >
                Investor Deck
              </a>
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
