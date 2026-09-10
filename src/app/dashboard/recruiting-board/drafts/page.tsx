import { RecruitingDraftsPage } from "@/components/recruiting-board/RecruitingDraftsPage";
import { StudioSessionPicker } from "@/components/recruiting-board/message-studio/StudioSessionPicker";
import { requirePageSessionAccess } from "@/lib/auth/page-guards";
import { listAuthorizedStudioSessions } from "@/lib/recruiting-board/message-studio/resume-studio-session";
import { studioDraftsHref } from "@/lib/recruiting-board/message-studio/studio-href";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function RecruitingBoardDraftsRoutePage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; target?: string }>;
}) {
  const params = await searchParams;
  const sessionId = params.session?.trim();
  const targetId = params.target?.trim() || null;

  if (sessionId) {
    await requirePageSessionAccess(sessionId);
    return <RecruitingDraftsPage initialTargetId={targetId} />;
  }

  const sessions = await listAuthorizedStudioSessions({ targetId });
  if (sessions.length === 1) {
    redirect(
      studioDraftsHref({
        sessionId: sessions[0]!.sessionId,
        targetId,
      }),
    );
  }

  return <StudioSessionPicker sessions={sessions} />;
}
