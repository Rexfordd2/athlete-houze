import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";
import { buildAuthEntryHref } from "@/lib/auth/safe-redirect";

export type SystemNavAudience = "athlete" | "investor";

/**
 * Athlete-facing page chrome (Privacy, Terms, account readiness). Only what an
 * athlete can use — no investor, founder, operator, or demo-only surfaces.
 */
const ATHLETE_LINKS = [
  { href: "/", label: "What Athlete Houze Does" },
  { href: "/opportunity-scan", label: "Opportunity Scan" },
  { href: buildAuthEntryHref("sign-up", "/dashboard"), label: "Create Account" },
  { href: buildAuthEntryHref("sign-in", "/dashboard"), label: "Sign In" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
] as const;

/** Investor, founder, and demo pages keep their own cross-links. */
const INVESTOR_LINKS = [
  { href: "/", label: "Home" },
  { href: "/demo", label: "Demo" },
  { href: "/dashboard/passport", label: "Passport" },
  { href: "/recruiting-board", label: "Recruiting Board" },
  { href: "/ecosystem-demo", label: "Ecosystem" },
  { href: "/investor-package", label: "Investors" },
] as const;

/** Optional footer/internal link — not in primary athlete-facing nav. */
export const FOUNDER_TOOLS_LINK = {
  href: "/founder/demand-crm",
  label: "Founder Tools",
} as const;

export function SystemNav({
  audience = "athlete",
}: {
  audience?: SystemNavAudience;
}) {
  const links = audience === "investor" ? INVESTOR_LINKS : ATHLETE_LINKS;
  return (
    <nav
      className="flex flex-wrap gap-x-3 gap-y-1 font-hud text-xs uppercase tracking-wider"
      aria-label="Site navigation"
      data-system-nav-audience={audience}
    >
      {links.map((link) => (
        <PrefetchSafeLink
          key={link.href}
          href={link.href}
          className="inline-flex min-h-11 items-center text-muted transition hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          {link.label}
        </PrefetchSafeLink>
      ))}
    </nav>
  );
}
