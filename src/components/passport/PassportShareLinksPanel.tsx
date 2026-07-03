import { GlassPanel } from "@/components/ui/GlassPanel";
import type { PassportShareLinkRow } from "@/db/schema/passport";

interface PassportShareLinksPanelProps {
  shareLinks: PassportShareLinkRow[];
}

export function PassportShareLinksPanel({ shareLinks }: PassportShareLinksPanelProps) {
  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Share Links
      </p>
      {shareLinks.length === 0 ? (
        <p className="mt-3 text-sm text-muted">
          No share links yet. Publish passport and create a demo share link.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {shareLinks.map((link) => (
            <li
              key={link.id}
              className="rounded-sm border border-white/10 p-3 text-sm"
            >
              <p className="text-white">{link.title ?? "Share link"}</p>
              <p className="mt-1 text-xs text-muted">
                Audience: {link.audience} · Status: {link.status} · Views:{" "}
                {link.accessCount}
              </p>
              <a
                href={`/passport/share/${link.shareToken}`}
                className="mt-2 inline-block text-xs text-electric hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                /passport/share/{link.shareToken.slice(0, 12)}…
              </a>
            </li>
          ))}
        </ul>
      )}
    </GlassPanel>
  );
}
