"use client";

import { useCallback, useState } from "react";
import { cn } from "@/lib/cn";

interface CopyableOutputCardProps {
  label: string;
  content: string;
  disclaimer?: string;
  className?: string;
  onDownload?: () => void;
  downloadLabel?: string;
}

export function CopyableOutputCard({
  label,
  content,
  disclaimer,
  className,
  onDownload,
  downloadLabel = "Download .txt",
}: CopyableOutputCardProps) {
  const [copied, setCopied] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [clipboardAvailable, setClipboardAvailable] = useState(true);

  const handleCopy = useCallback(async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(content);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } else {
        setClipboardAvailable(false);
        setShowManual(true);
      }
    } catch {
      setClipboardAvailable(false);
      setShowManual(true);
    }
  }, [content]);

  return (
    <div
      className={cn(
        "rounded-xl border border-white/10 bg-graphite/50 p-4",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-wider text-gold">{label}</p>
          {disclaimer ? (
            <p className="mt-1 text-[10px] text-amber-200/80">{disclaimer}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[44px] rounded-lg border border-electric/30 bg-electric/10 px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-electric transition hover:bg-electric/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-electric/60"
            aria-label={`Copy ${label} to clipboard`}
          >
            {copied ? "Copied!" : "Copy"}
          </button>
          {onDownload ? (
            <button
              type="button"
              onClick={onDownload}
              className="min-h-[44px] rounded-lg border border-white/10 px-4 py-2 font-hud text-[10px] uppercase tracking-wider text-muted transition hover:border-gold/30 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            >
              {downloadLabel}
            </button>
          ) : null}
        </div>
      </div>

      {!clipboardAvailable || showManual ? (
        <div className="mt-3">
          <p className="mb-2 text-[10px] text-muted">
            Clipboard unavailable — select and copy manually:
          </p>
          <textarea
            readOnly
            value={content}
            className="h-32 w-full resize-y rounded-lg border border-white/10 bg-carbon/80 p-3 font-mono text-xs text-white/80"
            aria-label={`${label} text for manual copy`}
          />
        </div>
      ) : (
        <p className="mt-3 line-clamp-3 font-mono text-[10px] text-muted">{content}</p>
      )}
    </div>
  );
}
