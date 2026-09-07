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
 * The player is mounted with the clip's canonical id as its React key, so
 * selecting another clip discards this component and its phase, timer, and
 * rendered X widget along with it. Within one clip, each load request also
 * carries a generation stamp: a timer or a widget promise belonging to an
 * earlier request cannot move the phase of a later one.
 *
 * Declining to load, an embed that fails, and a clip that no longer exists all
 * land in the same honest place: the source link, which stays available in
 * every phase because a provider can refuse an embed without the iframe ever
 * reporting an error.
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
  /** Bumped per load request and on unmount; stale async work is discarded. */
  const runRef = useRef(0);
  /** The request a widget has already been created for. */
  const renderedRunRef = useRef(-1);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      runRef.current += 1;
      clearTimer();
    },
    [clearTimer],
  );

  /** Move to a settled phase only if the request that started it is current. */
  const settle = useCallback(
    (run: number, next: Phase) => {
      if (runRef.current !== run) return;
      clearTimer();
      setPhase(next);
    },
    [clearTimer],
  );

  const request = useCallback(() => {
    const run = runRef.current + 1;
    runRef.current = run;
    clearTimer();
    setPhase("loading");
    timerRef.current = setTimeout(() => {
      if (runRef.current !== run) return;
      setPhase((current) => (current === "loading" ? "failed" : current));
    }, EMBED_TIMEOUT_MS);
  }, [clearTimer]);

  const renderXPost = useCallback(() => {
    const run = runRef.current;
    // `onReady` fires on every mount of an already-loaded script, so a retry
    // or a re-render must not start a second widget for the same request.
    if (renderedRunRef.current === run) return;

    const target = xTargetRef.current;
    const widgets = window.twttr?.widgets;
    if (!target || !statusId || !widgets) {
      settle(run, "failed");
      return;
    }
    renderedRunRef.current = run;
    target.replaceChildren();
    widgets
      .createTweet(statusId, target, {
        dnt: true,
        theme: "dark",
        conversation: "none",
        align: "center",
      })
      .then((node) => settle(run, node ? "ready" : "failed"))
      .catch(() => settle(run, "failed"));
  }, [settle, statusId]);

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
            </div>
          ) : null}

          {phase !== "idle" && phase !== "failed" && provider === "hudl" && embedUrl ? (
            <iframe
              src={embedUrl}
              title={`${title} — highlight film posted by ${attributionLabel}`}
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

      {/*
       * The source link stays on the page in every phase. A provider can
       * refuse a private or geo-blocked clip without the iframe reporting an
       * error, in which case the frame simply sits there — so watching at the
       * source must never depend on this component noticing a failure.
       */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <OpenAtSource sourceUrl={sourceUrl} provider={provider} title={title} />
        {/* The catalog's label already ends in "on Hudl" or "on X". */}
        <p className="text-xs text-muted">{`Posted by ${attributionLabel}.`}</p>
      </div>

      <p aria-live="polite" className="text-xs text-muted">
        {phase === "loading"
          ? `Loading the ${PROVIDER_NAME[provider]} player…`
          : phase === "ready"
            ? `${PROVIDER_NAME[provider]} player ready. Press play in the player to watch.`
            : ""}
      </p>

      {/*
       * The X widget script is only requested after the viewer asks for a post,
       * and `id` keeps it to a single load for the whole session no matter how
       * many posts are opened. Next.js runs `onReady` on first load and on
       * every later mount, which is what re-instantiates the widget after a
       * clip change discards this component.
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
