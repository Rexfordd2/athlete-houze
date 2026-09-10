import type { Metadata } from "next";
import { HighlightLibrary } from "@/components/highlights/HighlightLibrary";
import { resolveHighlightFilters } from "@/lib/highlights/catalog";

/**
 * Highlight Library.
 *
 * Sign-in is enforced at the edge for `/dashboard/*`; there is no athlete
 * record to resolve here because the catalog is curated public film and this
 * page reads no athlete data, no session, and no database. Requiring Setup
 * just to watch public film would gate the wrong thing.
 *
 * Dynamic because the filters and the selected clip live in the URL.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Highlight Library",
  robots: { index: false, follow: false },
};

export default async function HighlightLibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = resolveHighlightFilters(params);
  const rawClip = params.clip;
  const clipId = Array.isArray(rawClip) ? rawClip[0] : rawClip;

  return (
    <HighlightLibrary
      filters={filters}
      selectedClipId={typeof clipId === "string" ? clipId.trim().slice(0, 80) : null}
    />
  );
}
