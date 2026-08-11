"use client";

import dynamic from "next/dynamic";

/**
 * Cold document GET for `/dashboard/recruiting-board/board?session=…` must stay
 * under the Worker CPU budget. The full RecruitingBoardPage import graph is too
 * heavy to SSR on a new-tab isolate; load it client-only after the ownership
 * gate in the server page has already passed.
 */
const RecruitingBoardPage = dynamic(
  () =>
    import("@/components/recruiting-board/RecruitingBoardPage").then((m) => ({
      default: m.RecruitingBoardPage,
    })),
  {
    ssr: false,
    loading: () => (
      <div
        className="rounded-sm border border-white/10 bg-graphite/40 px-4 py-8"
        role="status"
        aria-live="polite"
      >
        <p className="font-hud text-xs uppercase tracking-wider text-muted animate-pulse">
          Loading Best 25 Board…
        </p>
      </div>
    ),
  },
);

export function BoardPageClient() {
  return <RecruitingBoardPage />;
}
