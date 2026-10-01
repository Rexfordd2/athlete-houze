"use client";

import dynamic from "next/dynamic";

const Hub = dynamic(
  () => import("./RecruitingFitMapHub").then((m) => ({ default: m.RecruitingFitMapHub })),
  { ssr: false, loading: () => <p className="text-sm text-muted">Loading Recruiting FitMap…</p> },
);
const Compare = dynamic(
  () =>
    import("./RecruitingFitMapCompare").then((m) => ({
      default: m.RecruitingFitMapCompare,
    })),
  { ssr: false, loading: () => <p className="text-sm text-muted">Loading comparison…</p> },
);
const Shortlist = dynamic(
  () =>
    import("./RecruitingFitMapShortlist").then((m) => ({
      default: m.RecruitingFitMapShortlist,
    })),
  { ssr: false, loading: () => <p className="text-sm text-muted">Loading shortlist…</p> },
);
const Program = dynamic(
  () =>
    import("./RecruitingFitMapProgram").then((m) => ({
      default: m.RecruitingFitMapProgram,
    })),
  { ssr: false, loading: () => <p className="text-sm text-muted">Loading program…</p> },
);
const Explore = dynamic(
  () =>
    import("./BrowseAllCollegesClient").then((m) => ({
      default: m.BrowseAllCollegesClient,
    })),
  { ssr: false, loading: () => <p className="text-sm text-muted">Loading program search…</p> },
);

/**
 * FitMap opens on the program search, so the root route and `/colleges` render
 * the same Explore surface with whatever session and filter params are present.
 */
export function RecruitingFitMapExploreClient() {
  return <Explore />;
}

export function RecruitingFitMapHubClient() {
  return <Hub />;
}

export function RecruitingFitMapCompareClient() {
  return <Compare />;
}

export function RecruitingFitMapShortlistClient() {
  return <Shortlist />;
}

export function RecruitingFitMapProgramClient({ programId }: { programId: string }) {
  return <Program programId={programId} />;
}
