import Link from "next/link";
import { redirect } from "next/navigation";
import { db, withDbTimeout } from "@/db/client";
import { AthleteSurfaceState } from "@/components/athlete-houze/AthleteSurfaceState";
import { RetrySurfaceButton } from "@/components/athlete-houze/RetrySurfaceButton";
import { ParentCoachBoard } from "@/components/support-team/ParentCoachBoard";
import { getOwnershipStore } from "@/lib/auth";
import { requirePageAthleteAccess } from "@/lib/auth/page-guards";
import { DEMO_ATHLETE_ID } from "@/lib/constants";
import {
  SUPPORT_BOARD_READ_RESOURCE,
  resolveSupportBoardCaller,
} from "@/lib/support-team/board-access";
import { resolveSupportBoardTab } from "@/lib/support-team/board-tabs";
import {
  loadParentCoachBoard,
  type ParentCoachBoardModel,
} from "@/lib/support-team/load-board";
import { deriveYouthStatus } from "@/lib/support-team/youth-status";

export const dynamic = "force-dynamic";

/**
 * Parent/Coach Board.
 *
 * Opening the board is a read: it is gated on read access rather than
 * `support_team_manage`, so an invited parent or coach can see the work they
 * are responsible for without being able to manage the roster. Rendering never
 * writes — expiring invitations and opening check-in requests happen only in
 * the explicit refresh action.
 */
export default async function SupportTeamPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const access = await requirePageAthleteAccess({
    resource: SUPPORT_BOARD_READ_RESOURCE,
  });
  if (access.athleteId === DEMO_ATHLETE_ID) {
    redirect("/dashboard/access-denied");
  }

  const tab = resolveSupportBoardTab((await searchParams).tab);
  const athlete = await getOwnershipStore().findAthleteById(access.athleteId);

  let board: ParentCoachBoardModel | null = null;
  try {
    const caller = await resolveSupportBoardCaller(db, access, access.athleteId);
    const youth = await deriveYouthStatus(db, {
      athleteId: access.athleteId,
      classification: athlete?.classification ?? "adult",
      gradYear: athlete?.gradYear ?? new Date().getUTCFullYear(),
    });
    board = await withDbTimeout(
      loadParentCoachBoard(db, {
        caller,
        athleteDisplayName: athlete?.displayName ?? "Athlete",
        isYouth: youth.isYouth,
        youthExplanation: youth.explanation,
        since: athlete?.createdAt ?? null,
      }),
      8_000,
      "Parent/Coach Board",
    );
  } catch {
    board = null;
  }

  if (!board) {
    return (
      <AthleteSurfaceState
        kind="server-error"
        title="The Parent/Coach Board could not load"
        body="This is a temporary problem, not a missing team. Your members, invitations, and check-ins are unchanged. Retry shortly."
      >
        <RetrySurfaceButton />
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        >
          Back to Home
        </Link>
      </AthleteSurfaceState>
    );
  }

  return <ParentCoachBoard board={board} activeTab={tab} />;
}
