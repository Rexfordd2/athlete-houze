import type { ProgramResourceLink } from "@/lib/college-universe/program-links";

function verificationCopy(link: ProgramResourceLink): string {
  if (link.verificationState === "verified") {
    const date = link.lastVerifiedAt ? link.lastVerifiedAt.slice(0, 10) : null;
    return date ? `Verified ${date}` : "Verified";
  }
  if (link.verificationState === "needs_recheck") return "Needs recheck";
  return "Unverified";
}

export function ProgramResourceLinks({
  links,
  heading,
}: {
  links: ProgramResourceLink[];
  heading?: string;
}) {
  if (links.length === 0) return null;
  return (
    <nav aria-label={heading ?? "Program resources"} className="mt-3">
      {heading ? (
        <p className="font-hud text-[10px] uppercase tracking-[0.14em] text-white/40">{heading}</p>
      ) : null}
      <ul className="mt-2 flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.key}>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-3 text-sm text-electric hover:border-electric/40"
            >
              <span>{link.label}</span>
              <span className="text-[10px] uppercase tracking-wider text-white/45">
                {verificationCopy(link)}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
