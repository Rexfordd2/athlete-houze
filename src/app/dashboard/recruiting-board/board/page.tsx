import { BoardPageClient } from "@/components/recruiting-board/BoardPageClient";
import { requirePageSessionAccess } from "@/lib/auth/page-guards";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Owned Best 25 Board document route.
 *
 * Cold new-tab requests with `?session=` authorize via a lightweight ownership
 * gate only, then hydrate the board client-side. The heavy RecruitingBoardPage
 * graph is intentionally not SSR'd (see BoardPageClient) so Worker CPU stays
 * within budget. Board data still comes from the bounded first-paint API after
 * hydrate — never full package JSON on this document path.
 */
export default async function RecruitingBoardTargetsPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  const params = await searchParams;
  const sessionId = params.session?.trim();
  if (!sessionId) {
    redirect("/dashboard/setup");
  }
  await requirePageSessionAccess(sessionId);
  return <BoardPageClient />;
}
