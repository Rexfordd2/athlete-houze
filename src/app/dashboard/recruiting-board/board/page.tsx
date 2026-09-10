import { BoardPageClient } from "@/components/recruiting-board/BoardPageClient";
import { isRecruitingSessionIdFormat } from "@/lib/recruiting-board/session-id";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Owned Best 25 Board document route.
 *
 * Cold / contended document GETs must stay inside the Worker CPU budget —
 * including when a heavy `/dashboard` RSC is still running on the same isolate.
 * Middleware already enforces Clerk auth. DashboardChrome renders a minimal
 * header for this path: no tool sidebar, no `useSearchParams` boundary, and no
 * link prefetching — only the compact tool drawer, which reads the session
 * selector from the URL when opened. This page only format-checks the session
 * selector, then hydrates a client-only board shell.
 *
 * Ownership authorization and the bounded Best 25 projection run once on the
 * board first-paint API after hydrate — never Neon, engine sync, drafts, plan,
 * Journey, or Passport on this document GET.
 *
 * Missing session query recovers on `/dashboard/recruiting-board`, not setup.
 */
export default async function RecruitingBoardTargetsPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  const params = await searchParams;
  const sessionId = params.session?.trim();
  if (isRecruitingSessionIdFormat(sessionId)) {
    return <BoardPageClient />;
  }
  redirect("/dashboard/recruiting-board");
}
