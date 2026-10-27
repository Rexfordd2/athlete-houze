"use client";

import { useSyncExternalStore } from "react";

function subscribeToHydration() {
  return () => {};
}

export type HydratedTimestampStyle = "date" | "dateTime" | "time";

/**
 * The server renders in UTC. A browser west of UTC can format a different
 * clock time, and a different calendar day, for the same instant. Hydration
 * uses the UTC text. The render after it switches to the viewer's local text.
 * The `dateTime` attribute keeps the original ISO instant.
 */
export function formatHydratedTimestamp(
  instant: Date,
  style: HydratedTimestampStyle,
  hydrated: boolean,
): string {
  const options: Intl.DateTimeFormatOptions =
    style === "date"
      ? { dateStyle: "medium" }
      : style === "time"
        ? { timeStyle: "short" }
        : { dateStyle: "medium", timeStyle: "short" };
  if (!hydrated) {
    return `${instant.toLocaleString("en-US", { ...options, timeZone: "UTC" })} UTC`;
  }
  return instant.toLocaleString(undefined, options);
}

export function HydratedTimestamp({
  instant,
  style = "dateTime",
}: {
  /** ISO instant. Null and invalid values do not throw and do not invent a time. */
  instant: string | null | undefined;
  style?: HydratedTimestampStyle;
}) {
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  if (!instant) return null;
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return <span>unknown time</span>;
  return <time dateTime={instant}>{formatHydratedTimestamp(date, style, hydrated)}</time>;
}
