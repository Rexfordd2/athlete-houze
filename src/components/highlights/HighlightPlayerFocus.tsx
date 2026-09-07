"use client";

import { useEffect, useRef } from "react";

/**
 * Put the newly selected clip's player on screen, with focus on its heading.
 *
 * Every reel links to `#highlight-player`, which is what makes the anchor work
 * without JavaScript and keeps a selection shareable. But on a client
 * navigation the router's fragment scroll races the smooth `scroll-behavior`
 * on the root element and settles a few hundred pixels short of the target: on
 * a phone the viewer ends up looking at the verification disclosure with the
 * player already above the fold. Correcting the position after the commit is
 * instant, which cancels the animation still in flight.
 *
 * Only a change of clip moves the page. The first render belongs to the
 * browser — a deep link with the fragment, or a restored scroll position — and
 * a heading already fully in view is left alone, which is the desktop case
 * where the player sits beside the browse list.
 */
export function HighlightPlayerFocus({
  anchorId,
  clipId,
}: {
  anchorId: string;
  clipId: string;
}) {
  const shownRef = useRef<string | null>(null);

  useEffect(() => {
    const previous = shownRef.current;
    shownRef.current = clipId;
    if (previous === null || previous === clipId) return;

    const heading = document.getElementById(anchorId);
    if (!heading) return;

    heading.focus({ preventScroll: true });
    const box = heading.getBoundingClientRect();
    if (box.top < 0 || box.bottom > window.innerHeight) {
      heading.scrollIntoView({ behavior: "instant", block: "start" });
    }
  }, [anchorId, clipId]);

  return null;
}
