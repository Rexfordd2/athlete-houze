import { RecruitingCoachReviewPage } from "@/components/recruiting-board/RecruitingCoachReviewPage";
import { RecruitingBoardNav } from "@/components/recruiting-board/RecruitingBoardNav";
import { SafetyBanner } from "@/components/recruiting-board/SafetyBanner";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function CoachReviewRoutePage({ params }: PageProps) {
  const { sessionId } = await params;

  return (
    <div className="overflow-x-hidden space-y-6">
      <SafetyBanner />
      <RecruitingBoardNav />
      <RecruitingCoachReviewPage sessionId={sessionId} />
    </div>
  );
}
