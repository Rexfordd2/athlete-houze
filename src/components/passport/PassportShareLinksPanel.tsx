"use client";

import { useState, useTransition } from "react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { PassportShareLinkRow } from "@/db/schema/passport";
import { revokePassportShareLinkAction } from "@/app/actions/passport-actions";

interface PassportShareLinksPanelProps {
  shareLinks: PassportShareLinkRow[];
}

export function PassportShareLinksPanel({ shareLinks }: PassportShareLinksPanelProps) {
  const [rows, setRows] = useState(shareLinks);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function revoke(linkId: string) {
    setError(null);
    setPendingId(linkId);
    startTransition(async () => {
      const result = await revokePassportShareLinkAction(linkId);
      setPendingId(null);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setRows((prev) =>
        prev.map((row) =>
          row.id === linkId ? { ...row, status: "revoked" as const } : row,
        ),
      );
    });
  }

  return (
    <GlassPanel>
      <p className="font-hud text-xs uppercase tracking-[0.2em] text-gold">
        Share Links
      </p>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted">
          No share links yet. Publish the passport first, then create a link for
          a specific audience.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((link) => (
            <li
              key={link.id}
              className="rounded-sm border border-white/10 p-3 text-sm"
              data-passport-share-link
              data-passport-share-status={link.status}
              data-passport-share-audience={link.audience}
            >
              <p className="text-white">{link.title ?? "Share link"}</p>
              <p className="mt-1 text-xs text-muted">
                Audience: {link.audience} · Status: {link.status} · Views:{" "}
                {link.accessCount}
                {link.expiresAt
                  ? ` · Expires ${new Date(link.expiresAt).toLocaleDateString()}`
                  : " · No expiry"}
              </p>
              {link.status === "active" ? (
                <a
                  href={`/passport/share/${link.shareToken}`}
                  className="mt-1 inline-flex min-h-11 items-center break-all text-xs text-electric hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  /passport/share/{link.shareToken.slice(0, 12)}…
                </a>
              ) : (
                <p className="mt-2 text-xs text-muted">Link revoked — no longer accessible.</p>
              )}
              {link.status === "active" ? (
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center rounded-sm font-hud text-[11px] uppercase tracking-wider text-red-300 transition hover:text-red-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
                  disabled={pending && pendingId === link.id}
                  onClick={() => revoke(link.id)}
                >
                  {pending && pendingId === link.id ? "Revoking…" : "Revoke link"}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {error ? <p className="mt-3 text-sm text-red-300">{error}</p> : null}
    </GlassPanel>
  );
}
