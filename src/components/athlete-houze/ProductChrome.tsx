"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AHMonogram } from "@/components/brand/Logo";
import { AuthEntryLinks } from "@/components/auth/AuthEntryLinks";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { cn } from "@/lib/cn";

/**
 * Athlete-facing public navigation.
 *
 * This chrome is what a first-time athlete sees before an account exists, so
 * it only offers what an athlete can use: what the product does, the active
 * guided entry points, account entry, and the legal pages. Investor, founder,
 * operator, walkthrough, and demo-only surfaces keep their routes and are
 * reached from their own entry points (`PageShell` with the investor
 * audience), never from here.
 *
 * `headerClass` controls when a link fits in the header row; every link stays
 * in the footer at every width.
 */
const PRODUCT_LINKS = [
  { href: "/", label: "What Athlete Houze Does", prefetch: true, alwaysVisible: false, headerClass: "hidden lg:inline-flex" },
  { href: "/opportunity-scan", label: "Opportunity Scan", prefetch: true, alwaysVisible: true, headerClass: "hidden sm:inline-flex" },
  { href: "/proof-sprint", label: "Proof Sprint", prefetch: true, alwaysVisible: true, headerClass: "hidden lg:inline-flex" },
  { href: "/recruiting-board", label: "Recruiting Board", prefetch: true, alwaysVisible: false, headerClass: null },
  { href: "/dashboard/passport", label: "Passport", prefetch: false, alwaysVisible: false, headerClass: null },
] as const;

const FOOTER_LINKS = PRODUCT_LINKS.filter((link) => link.href !== "/dashboard/passport");

interface ProductChromeProps {
  children: React.ReactNode;
}

export function ProductChrome({ children }: ProductChromeProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="min-h-screen bg-carbon text-white">
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 transition-all duration-300",
          scrolled
            ? "border-b border-white/10 bg-carbon/90 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl"
            : "bg-transparent",
        )}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <PrefetchSafeLink
            href="/"
            aria-label="Athlete Houze home"
            className="group flex shrink-0 items-center gap-3 focus-ring rounded-sm"
          >
            <div className="h-9 w-9 transition group-hover:drop-shadow-[0_0_12px_rgba(201,169,98,0.5)]">
              <AHMonogram />
            </div>
            <div className="hidden md:block">
              <p className="font-display text-[10px] tracking-[0.35em] text-gold">ATHLETE HOUZE</p>
              <p className="font-hud text-[9px] uppercase tracking-wider text-muted">
                Guided beta · One clear result
              </p>
            </div>
          </PrefetchSafeLink>

          <nav
            className="flex min-w-0 items-center gap-3 sm:gap-5"
            aria-label="Primary navigation"
            data-athlete-public-nav="header"
          >
            {PRODUCT_LINKS.filter((link) => link.headerClass).map((link) => (
              <PrefetchSafeLink
                key={link.href}
                href={link.href}
                prefetch={link.prefetch}
                className={cn(
                  "min-h-11 items-center font-hud text-xs uppercase tracking-wider text-muted transition hover:text-gold",
                  link.headerClass,
                )}
              >
                {link.label}
              </PrefetchSafeLink>
            ))}
            <AuthEntryLinks
              returnTo="/dashboard"
              variant="header"
              showContinueSetup={false}
              className="flex-nowrap gap-3"
            />
          </nav>
        </div>
      </header>

      <main id="main">{children}</main>

      <footer
        className="border-t border-white/10 bg-graphite/40"
        data-athlete-public-nav="footer"
      >
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="font-display text-sm text-white">Athlete Houze</p>
            <p className="mt-1 text-xs text-muted">Guided beta · Momentum, not magic.</p>
          </div>
          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center gap-x-4 gap-y-1 font-hud text-[10px] uppercase tracking-wider"
          >
            {FOOTER_LINKS.map((link) => (
              <PrefetchSafeLink
                key={link.href}
                href={link.href}
                prefetch={link.prefetch}
                className="inline-flex min-h-11 items-center text-muted transition hover:text-gold"
              >
                {link.label}
              </PrefetchSafeLink>
            ))}
            <PrefetchSafeLink
              href="/founding-athlete"
              className="inline-flex min-h-11 items-center text-muted transition hover:text-gold"
            >
              Guided Pilot
            </PrefetchSafeLink>
            <PrefetchSafeLink
              href="/privacy"
              className="inline-flex min-h-11 items-center text-muted transition hover:text-gold"
            >
              Privacy
            </PrefetchSafeLink>
            <PrefetchSafeLink
              href="/terms"
              className="inline-flex min-h-11 items-center text-muted transition hover:text-gold"
            >
              Terms
            </PrefetchSafeLink>
            <PrefetchSafeLink
              href="/dashboard"
              prefetch={false}
              className="inline-flex min-h-11 items-center text-muted transition hover:text-gold"
            >
              Account
            </PrefetchSafeLink>
            <AuthEntryLinks
              returnTo="/dashboard"
              variant="inline"
              showContinueSetup={false}
              className="contents"
            />
          </nav>
        </div>
      </footer>
    </div>
  );
}

export function HeroKeywordTicker() {
  const keywords = ["Scan", "Fit", "Proof", "Plan", "Review"];

  return (
    <motion.div
      className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.8, duration: 0.6 }}
    >
      {keywords.map((word, i) => (
        <span key={word} className="flex items-center gap-2">
          <span className="font-hud text-[10px] tracking-[0.2em] text-electric/80 uppercase">
            {word}
          </span>
          {i < keywords.length - 1 ? (
            <span className="text-white/20" aria-hidden>
              ·
            </span>
          ) : null}
        </span>
      ))}
    </motion.div>
  );
}
