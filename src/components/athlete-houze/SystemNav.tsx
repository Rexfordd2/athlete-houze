import { PrefetchSafeLink } from "@/components/navigation/PrefetchSafeLink";

/** Public / marketing chrome — not the athlete product nav. */
const PRIMARY_LINKS = [
  { href: "/", label: "Home" },
  { href: "/demo", label: "Demo" },
  { href: "/dashboard/passport", label: "Passport" },
  { href: "/dashboard/recruiting-board", label: "Recruiting Board" },
  { href: "/ecosystem-demo", label: "Ecosystem" },
  { href: "/investor-package", label: "Investors" },
] as const;

/** Optional footer/internal link — not in primary athlete-facing nav. */
export const FOUNDER_TOOLS_LINK = {
  href: "/founder/demand-crm",
  label: "Founder Tools",
} as const;

export function SystemNav() {
  return (
    <nav
      className="flex flex-wrap gap-3 font-hud text-xs uppercase tracking-wider"
      aria-label="Site navigation"
    >
      {PRIMARY_LINKS.map((link) => (
        <PrefetchSafeLink
          key={link.href}
          href={link.href}
          className="text-muted transition hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          {link.label}
        </PrefetchSafeLink>
      ))}
    </nav>
  );
}
