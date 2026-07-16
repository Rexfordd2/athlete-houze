import { RecruitingBoardPage } from "@/components/recruiting-board/RecruitingBoardPage";
import { requirePageSessionAccess } from "@/lib/auth/page-guards";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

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
  return <RecruitingBoardPage />;
}
