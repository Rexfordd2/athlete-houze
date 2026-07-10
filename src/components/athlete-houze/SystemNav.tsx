import Link from "next/link";

const PRIMARY_LINKS = [
  { href: "/", label: "Home" },
  { href: "/demo", label: "Demo" },
  { href: "/dashboard/passport", label: "Passport" },
  { href: "/dashboard/recruiter-map", label: "Recruiter Map" },
  // Recruiting Board: private beta — direct URL only until nav exposure is approved.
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
    <nav className="flex flex-wrap gap-3 font-hud text-xs uppercase tracking-wider">
      {PRIMARY_LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="text-muted transition hover:text-gold"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
