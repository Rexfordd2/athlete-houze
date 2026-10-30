"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { AHMonogram } from "@/components/brand/Logo";
import { AuthEntryLinks } from "@/components/auth/AuthEntryLinks";
import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { cn } from "@/lib/cn";
import { FIRST_PARTY_APPS, PUBLIC_NAV_LINKS } from "@/lib/athlete-houze/ecosystem-home";
import { ExternalLink } from "./ecosystem-home/ExternalLink";
import { buildManualBetaMailtoHref } from "@/lib/recruiting-board/manual-beta-onboarding";

const PRODUCT_LINKS = [
  { href: "/opportunity-scan", label: "Opportunity Scan", prefetch: true, alwaysVisible: true },
  { href: "/proof-sprint", label: "Proof Sprint", prefetch: true, alwaysVisible: true },
  { href: "/recruiting-board", label: "Recruiting Board", prefetch: true, alwaysVisible: false },
  { href: "/experience", label: "Connected Experience", prefetch: true, alwaysVisible: false },
  { href: "/portfolio-preview", label: "Portfolio Preview", prefetch: true, alwaysVisible: false },
  { href: "/investor-deck", label: "Investor experience", prefetch: true, alwaysVisible: false },
  { href: "/dashboard/passport", label: "Passport", prefetch: false, alwaysVisible: false },
] as const;

/** Opportunity Scan and Proof Sprint stay reachable from every public page. */
const CONTEXT_CTAS = PRODUCT_LINKS.filter((link) => link.alwaysVisible);
const SCAN_CTA = CONTEXT_CTAS[0];
const SPRINT_CTA = CONTEXT_CTAS[1];

const ACCOUNT_HREF = buildManualBetaMailtoHref();

const NAV_LINK_CLASS =
  "inline-flex min-h-11 items-center rounded-sm font-hud text-xs font-semibold uppercase tracking-wider text-white/75 transition hover:text-gold aria-[current=page]:text-gold focus-ring";

const FOOTER_LINK_CLASS = "rounded-sm text-muted transition hover:text-gold focus-ring";

interface ProductChromeProps {
  children: React.ReactNode;
}

export function ProductChrome({ children }: ProductChromeProps) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const closeMenu = useCallback((returnFocus: boolean) => {
    setMenuOpen(false);
    if (returnFocus) menuButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen, closeMenu]);

  const closeOnLinkClick = (event: React.MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("a")) closeMenu(false);
  };

  return (
    <div className="min-h-screen bg-carbon text-white">
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 border-b transition-all duration-300",
          scrolled || menuOpen
            ? "border-white/10 bg-carbon/95 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-xl"
            : "border-transparent bg-transparent",
        )}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <PrefetchSafeLink
            href="/"
            aria-label="Athlete Houze home"
            className="group flex shrink-0 items-center gap-3 focus-ring rounded-sm"
          >
            <div className="h-9 w-9 transition group-hover:drop-shadow-[0_0_12px_rgba(201,169,98,0.5)]">
              <AHMonogram />
            </div>
            <div className="hidden xl:block">
              <p className="font-display text-[10px] tracking-[0.35em] text-gold">ATHLETE HOUZE</p>
              <p className="font-hud text-[10px] uppercase tracking-wider text-muted">
                Athlete intelligence hub
              </p>
            </div>
          </PrefetchSafeLink>

          <nav aria-label="Primary navigation" className="hidden lg:block">
            <ul className="flex items-center gap-4 xl:gap-6">
              {PUBLIC_NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <PrefetchSafeLink
                    href={link.href}
                    aria-current={link.href === "/" && pathname === "/" ? "page" : undefined}
                    className={NAV_LINK_CLASS}
                  >
                    {link.label}
                  </PrefetchSafeLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <PrefetchSafeLink
              href={SPRINT_CTA.href}
              prefetch={SPRINT_CTA.prefetch}
              className={cn(NAV_LINK_CLASS, "hidden xl:inline-flex")}
            >
              {SPRINT_CTA.label}
            </PrefetchSafeLink>
            <PrefetchSafeLink
              href={SCAN_CTA.href}
              prefetch={SCAN_CTA.prefetch}
              className="inline-flex min-h-11 items-center whitespace-nowrap rounded-lg bg-gradient-to-r from-gold to-gold-dark px-3 font-hud text-xs font-semibold uppercase tracking-wider text-carbon transition hover:shadow-[0_0_24px_rgba(201,169,98,0.45)] focus-ring sm:px-4"
            >
              <span className="sm:hidden">Free scan</span>
              <span className="hidden sm:inline">Free {SCAN_CTA.label}</span>
            </PrefetchSafeLink>
            <AuthEntryLinks
              returnTo="/opportunity-scan"
              variant="header"
              showContinueSetup={false}
              className="hidden lg:flex"
            />
            <button
              ref={menuButtonRef}
              type="button"
              aria-expanded={menuOpen}
              aria-controls="public-site-menu"
              onClick={() => setMenuOpen((open) => !open)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-white/15 px-3 font-hud text-xs font-semibold uppercase tracking-wider text-white transition hover:border-gold/40 focus-ring lg:hidden"
            >
              <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden>
                {menuOpen ? (
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                )}
              </svg>
              <span>{menuOpen ? "Close" : "Menu"}</span>
            </button>
          </div>
        </div>

        {menuOpen ? (
          <div
            id="public-site-menu"
            onClick={closeOnLinkClick}
            className="max-h-[calc(100svh-4.25rem)] overflow-y-auto border-t border-white/10 bg-carbon lg:hidden"
          >
            <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
              <nav aria-label="Site menu">
                <ul className="grid gap-1 sm:grid-cols-2">
                  {PUBLIC_NAV_LINKS.map((link) => (
                    <li key={link.href}>
                      <PrefetchSafeLink
                        href={link.href}
                        aria-current={link.href === "/" && pathname === "/" ? "page" : undefined}
                        className="flex min-h-12 items-center rounded-lg px-3 font-hud text-sm font-semibold uppercase tracking-wider text-white/85 transition hover:bg-white/5 hover:text-gold aria-[current=page]:text-gold focus-ring"
                      >
                        {link.label}
                      </PrefetchSafeLink>
                    </li>
                  ))}
                </ul>
              </nav>
              <div className="mt-5 grid gap-3 border-t border-white/10 pt-5 sm:grid-cols-2">
                {CONTEXT_CTAS.map((cta, index) => (
                  <PrefetchSafeLink
                    key={cta.href}
                    href={cta.href}
                    prefetch={cta.prefetch}
                    className={cn(
                      "inline-flex min-h-12 items-center justify-center rounded-lg px-4 font-hud text-sm font-semibold uppercase tracking-wider transition focus-ring",
                      index === 0
                        ? "bg-gradient-to-r from-gold to-gold-dark text-carbon"
                        : "border border-white/20 text-white hover:border-gold/40 hover:text-gold",
                    )}
                  >
                    {index === 0 ? `Start Free ${cta.label}` : `See the ${cta.label}`}
                  </PrefetchSafeLink>
                ))}
              </div>
              <AuthEntryLinks
                returnTo="/opportunity-scan"
                variant="stack"
                showContinueSetup={false}
                className="mt-4"
              />
            </div>
          </div>
        ) : null}
      </header>
      {menuOpen ? (
        <div
          aria-hidden
          data-public-menu-backdrop
          onClick={() => closeMenu(true)}
          className="fixed inset-0 z-40 bg-black/80 lg:hidden"
        />
      ) : null}

      <main id="main">{children}</main>

      <footer className="border-t border-white/10 bg-graphite/40">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="font-display text-sm text-white">Athlete Houze</p>
            <p className="mt-1 text-xs text-muted">Athlete intelligence hub · Momentum, not magic.</p>
          </div>
          <div className="flex flex-wrap gap-4 font-hud text-[10px] uppercase tracking-wider">
            <PrefetchSafeLink href="/privacy" className={FOOTER_LINK_CLASS}>
              Privacy
            </PrefetchSafeLink>
            <PrefetchSafeLink href="/terms" className={FOOTER_LINK_CLASS}>
              Terms
            </PrefetchSafeLink>
            <PrefetchSafeLink
              href="/dashboard"
              prefetch={false}
              className={FOOTER_LINK_CLASS}
            >
              Account
            </PrefetchSafeLink>
            <a href={ACCOUNT_HREF} className={FOOTER_LINK_CLASS}>
              Create Beta Account
            </a>
            <AuthEntryLinks
              returnTo="/opportunity-scan"
              variant="inline"
              showContinueSetup={false}
              className="contents"
            />
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 pb-6 sm:px-6">
          <p className="font-hud text-[10px] uppercase tracking-[0.2em] text-muted">
            Ecosystem apps · open in a new tab
          </p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 font-hud text-[10px] uppercase tracking-wider">
            {FIRST_PARTY_APPS.map((app) => (
              <ExternalLink
                key={app.provider}
                href={app.url}
                kind="first-party-app"
                className="text-muted transition hover:text-gold"
              >
                {app.name}
              </ExternalLink>
            ))}
          </div>
        </div>
        <div className="mx-auto max-w-7xl px-4 pb-8 sm:px-6">
          <p className="font-hud text-[10px] uppercase tracking-[0.2em] text-muted">
            More from Athlete Houze
          </p>
          <div className="mt-3 flex flex-wrap gap-4 font-hud text-[10px] uppercase tracking-wider">
            <PrefetchSafeLink href="/experience" className={FOOTER_LINK_CLASS}>
              Enter experience
            </PrefetchSafeLink>
            <PrefetchSafeLink href="/recruiting-board" className={FOOTER_LINK_CLASS}>
              Recruiting Board
            </PrefetchSafeLink>
            <PrefetchSafeLink href="/portfolio-preview" className={FOOTER_LINK_CLASS}>
              Portfolio Preview
            </PrefetchSafeLink>
            <PrefetchSafeLink href="/investor-deck" className={FOOTER_LINK_CLASS}>
              Investor experience
            </PrefetchSafeLink>
            <PrefetchSafeLink
              href="/founding-athlete"
              className={FOOTER_LINK_CLASS}
            >
              Guided Pilot
            </PrefetchSafeLink>
            <PrefetchSafeLink href="/ecosystem-demo" className={FOOTER_LINK_CLASS}>
              Ecosystem demo
            </PrefetchSafeLink>
            <PrefetchSafeLink href="/investor-package" className={FOOTER_LINK_CLASS}>
              Investors
            </PrefetchSafeLink>
            <PrefetchSafeLink href="/demo/walkthrough" className={FOOTER_LINK_CLASS}>
              Walkthrough
            </PrefetchSafeLink>
          </div>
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
