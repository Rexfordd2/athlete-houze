import { BoardPageClient } from "@/components/recruiting-board/BoardPageClient";
import { isRecruitingSessionIdFormat } from "@/lib/recruiting-board/session-id";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Owned Best 25 Board document route.
 *
 * Cold new-tab `?session=` requests must stay inside the Worker CPU budget.
 * Middleware already enforces Clerk auth. This document path only format-checks
 * the session selector, then hydrates a client-only board shell.
 *
 * Ownership authorization and the bounded Best 25 projection run once on the
 * board first-paint API after hydrate — never full package JSON, drafts, plan,
 * Journey, or Passport on this document GET.
 */
export default async function RecruitingBoardTargetsPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  const params = await searchParams;
  const sessionId = params.session?.trim();
  if (!isRecruitingSessionIdFormat(sessionId)) {
    redirect("/dashboard/setup");
  }
  return <BoardPageClient />;
}
