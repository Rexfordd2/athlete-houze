"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import type { HighlightEmbedMode } from "@/lib/highlights/schema";
import type { HighlightProvider } from "@/lib/highlights/source-url";

/**
 * The one active player on the page.
 *
 * Nothing third-party loads until the viewer asks for it: until then this is
 * plain local markup with a source link, so opening the library makes no
 * request to Hudl or X. The provider's own player is used — there is no MP4
 * URL, no rehosted file, and no stored provider markup.
 *
 * Declining to load, an embed that fails, and a clip that no longer exists all
 * land in the same honest place: the source link, with a plain explanation.
 */

const X_WIDGET_SRC = "https://platform.twitter.com/widgets.js";
const EMBED_TIMEOUT_MS = 12_000;

type Phase = "idle" | "loading" | "ready" | "failed";

interface XWidgets {
  createTweet: (
    statusId: string,
    target: HTMLElement,
    options?: Record<string, unknown>,
  ) => Promise<HTMLElement | undefined>;
}

declare global {
  interface Window {
    twttr?: { widgets?: XWidgets };
  }
}

const PROVIDER_NAME: Record<HighlightProvider, string> = {
  hudl: "Hudl",
  x: "X",
};

function OpenAtSource({
  sourceUrl,
  provider,
  title,
}: {
  sourceUrl: string;
  provider: HighlightProvider;
  title: string;
}) {
  return (
    <a
      href={sourceUrl}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white transition hover:border-gold/40 hover:text-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
    >
      {`Open on ${PROVIDER_NAME[provider]}`}
      <span className="sr-only">{` — ${title} (opens in a new tab)`}</span>
    </a>
  );
}

export function HighlightPlayer({
  provider,
  embedMode,
  embedUrl,
  statusId,
  sourceUrl,
  title,
  attributionLabel,
}: {
  provider: HighlightProvider;
  embedMode: HighlightEmbedMode;
  embedUrl: string | null;
  statusId: string | null;
  sourceUrl: string;
  title: string;
  attributionLabel: string;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const xTargetRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const request = useCallback(() => {
    setPhase("loading");
    clearTimer();
    timerRef.current = setTimeout(() => {
      setPhase((current) => (current === "loading" ? "failed" : current));
    }, EMBED_TIMEOUT_MS);
  }, [clearTimer]);

  const renderXPost = useCallback(() => {
    const target = xTargetRef.current;
    const widgets = window.twttr?.widgets;
    if (!target || !statusId || !widgets) {
      clearTimer();
      setPhase("failed");
      return;
    }
    target.replaceChildren();
    widgets
      .createTweet(statusId, target, {
        dnt: true,
        theme: "dark",
        conversation: "none",
        align: "center",
      })
      .then((node) => {
        clearTimer();
        setPhase(node ? "ready" : "failed");
      })
      .catch(() => {
        clearTimer();
        setPhase("failed");
      });
  }, [clearTimer, statusId]);

  const canEmbed =
    embedMode === "official_embed" &&
    ((provider === "hudl" && Boolean(embedUrl)) ||
      (provider === "x" && Boolean(statusId)));

  if (!canEmbed) {
    return (
      <div className="space-y-3 rounded-sm border border-white/10 bg-black/30 p-4">
        <p className="text-sm text-white/85">
          This clip is listed as a link only, so it is not embedded here. Watch
          it on {PROVIDER_NAME[provider]}.
        </p>
        <OpenAtSource sourceUrl={sourceUrl} provider={provider} title={title} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-sm border border-white/10 bg-black/40">
        <div className="aspect-video w-full">
          {phase === "idle" || phase === "failed" ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-5 text-center">
              {phase === "failed" ? (
                <p className="max-w-sm text-sm text-white/85">
                  The {PROVIDER_NAME[provider]} player did not load. The clip may
                  have been made private or removed by whoever posted it.
                </p>
              ) : (
                <p className="max-w-sm text-sm text-white/85">
                  Play the film from {PROVIDER_NAME[provider]}. Loading it sends
                  a request to {PROVIDER_NAME[provider]}; nothing loads until you
                  choose to.
                </p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={request}
                  className="inline-flex min-h-11 items-center rounded-sm bg-gold/90 px-4 py-2 text-sm font-semibold text-carbon transition hover:bg-gold focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                >
                  {phase === "failed"
                    ? "Try loading again"
                    : `Load ${PROVIDER_NAME[provider]} player`}
                  <span className="sr-only">{` for ${title}`}</span>
                </button>
                <OpenAtSource
                  sourceUrl={sourceUrl}
                  provider={provider}
                  title={title}
                />
              </div>
            </div>
          ) : null}

          {phase !== "idle" && phase !== "failed" && provider === "hudl" && embedUrl ? (
            <iframe
              src={embedUrl}
              title={`${title} — highlight film on Hudl, posted by ${attributionLabel}`}
              className="h-full w-full"
              allow="fullscreen; encrypted-media; picture-in-picture"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => {
                clearTimer();
                setPhase("ready");
              }}
              onError={() => {
                clearTimer();
                setPhase("failed");
              }}
            />
          ) : null}

          {phase !== "idle" && phase !== "failed" && provider === "x" ? (
            <div className="h-full w-full overflow-y-auto">
              <div ref={xTargetRef} />
            </div>
          ) : null}
        </div>
      </div>

      <p aria-live="polite" className="text-xs text-muted">
        {phase === "loading"
          ? `Loading the ${PROVIDER_NAME[provider]} player…`
          : phase === "ready"
            ? `Playing from ${PROVIDER_NAME[provider]}. ${attributionLabel} owns this film.`
            : ""}
      </p>

      {/*
       * The X widget script is only requested after the viewer asks for a post,
       * and `id` keeps it to a single load for the whole session no matter how
       * many posts are opened.
       */}
      {provider === "x" && phase === "loading" ? (
        <Script
          id="x-widgets"
          src={X_WIDGET_SRC}
          strategy="lazyOnload"
          onReady={renderXPost}
          onError={() => {
            clearTimer();
            setPhase("failed");
          }}
        />
      ) : null}
    </div>
  );
}
