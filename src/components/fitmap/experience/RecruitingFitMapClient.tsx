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
