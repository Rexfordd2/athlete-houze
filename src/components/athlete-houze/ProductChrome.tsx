"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AHMonogram } from "@/components/brand/Logo";
import { AuthEntryLinks } from "@/components/auth/AuthEntryLinks";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { cn } from "@/lib/cn";
import { FOUNDER_TOOLS_LINK } from "./SystemNav";
import { buildManualBetaMailtoHref } from "@/lib/recruiting-board/manual-beta-onboarding";

/**
 * Public product chrome. Private dashboard destinations set prefetch={false}
 * so authenticated `/football` Save Board status checks are not starved by
 * expensive protected RSC prefetches (Command Center / Passport) before claim.
 */
const PRODUCT_LINKS = [
  // Recruiting Board is the public entry point, so it stays visible at every breakpoint.
  { href: "/recruiting-board", label: "Recruiting Board", prefetch: true, alwaysVisible: true },
  { href: "/experience", label: "Connected Experience", prefetch: true, alwaysVisible: true },
  // Session-only NILRoster preview — secondary discovery, never the primary CTA.
  { href: "/portfolio-preview", label: "Portfolio Preview", prefetch: true, alwaysVisible: false },
  { href: "/investor-deck", label: "Investor experience", prefetch: true, alwaysVisible: false },
  { href: "/football", label: "Football Plan", prefetch: true, alwaysVisible: false },
  // Private dashboard destinations stay prefetch={false} so public Save Board
  // status checks are not starved by expensive protected RSC prefetches.
  { href: "/dashboard/passport", label: "Passport", prefetch: false, alwaysVisible: false },
] as const;

const PARTNER_HREF = buildManualBetaMailtoHref();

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
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          {/* Wordmark is hidden below sm, so the link needs its own name. */}
          <PrefetchSafeLink
            href="/"
            aria-label="Athlete Houze home"
            className="group flex items-center gap-3 focus-ring rounded-sm"
          >
            <div className="h-9 w-9 transition group-hover:drop-shadow-[0_0_12px_rgba(201,169,98,0.5)]">
              <AHMonogram />
            </div>
            <div className="hidden sm:block">
              <p className="font-display text-[10px] tracking-[0.35em] text-gold">ATHLETE HOUZE</p>
              <p className="font-hud text-[9px] uppercase tracking-wider text-muted">
                AI Growth Staff · Private beta
              </p>
            </div>
          </PrefetchSafeLink>

          <nav className="flex items-center gap-4 sm:gap-6">
            {PRODUCT_LINKS.map((link) => (
              <PrefetchSafeLink
                key={link.href}
                href={link.href}
                prefetch={link.prefetch}
                className={cn(
                  "font-hud text-xs uppercase tracking-wider text-muted transition hover:text-gold",
                  link.alwaysVisible ? "inline" : "hidden sm:inline",
                )}
              >
                {link.label}
              </PrefetchSafeLink>
            ))}
            <PrefetchSafeLink
              href="/dashboard"
              prefetch={false}
              className="hidden font-hud text-xs uppercase tracking-wider text-muted transition hover:text-white sm:inline"
            >
              Account
            </PrefetchSafeLink>
            <a
              href={PARTNER_HREF}
              className="hidden font-hud text-xs uppercase tracking-wider text-gold transition hover:text-white sm:inline focus-ring rounded-sm"
            >
              Create Beta Account
            </a>
            <AuthEntryLinks
              returnTo="/football"
              variant="header"
              showContinueSetup={false}
              className="shrink-0"
            />
            <PrefetchSafeLink
              href="/experience"
              className="rounded-lg bg-gradient-to-r from-gold to-gold-dark px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-carbon transition hover:shadow-[0_0_24px_rgba(201,169,98,0.45)] focus-ring"
            >
              Enter experience
            </PrefetchSafeLink>
          </nav>
        </div>
      </header>

      <main id="main">{children}</main>

      <footer className="border-t border-white/10 bg-graphite/40">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="font-display text-sm text-white">Athlete Houze</p>
            <p className="mt-1 text-xs text-muted">
              Private beta · Momentum, not magic.
            </p>
          </div>
          <div className="flex flex-wrap gap-4 font-hud text-[10px] uppercase tracking-wider">
            <PrefetchSafeLink href="/privacy" className="text-muted transition hover:text-gold">
              Privacy
            </PrefetchSafeLink>
            <PrefetchSafeLink href="/terms" className="text-muted transition hover:text-gold">
              Terms
            </PrefetchSafeLink>
            <PrefetchSafeLink
              href="/founding-athlete"
              className="text-muted transition hover:text-gold"
            >
              Founding Athlete Pilot
            </PrefetchSafeLink>
            <PrefetchSafeLink href="/ecosystem-demo" className="text-muted transition hover:text-gold">
              Ecosystem
            </PrefetchSafeLink>
            <PrefetchSafeLink href="/investor-package" className="text-muted transition hover:text-gold">
              Investors
            </PrefetchSafeLink>
            <PrefetchSafeLink href="/demo/walkthrough" className="text-muted transition hover:text-gold">
              Walkthrough
            </PrefetchSafeLink>
            <PrefetchSafeLink href={FOUNDER_TOOLS_LINK.href} className="text-muted transition hover:text-gold">
              {FOUNDER_TOOLS_LINK.label}
            </PrefetchSafeLink>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function HeroKeywordTicker() {
  const keywords = ["Train", "Prove", "Momentum", "Visibility", "Opportunity"];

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
