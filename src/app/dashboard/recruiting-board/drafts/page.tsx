import { RecruitingDraftsPage } from "@/components/recruiting-board/RecruitingDraftsPage";
import { requirePageSessionAccess } from "@/lib/auth/page-guards";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function RecruitingBoardDraftsRoutePage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string }>;
}) {
  const params = await searchParams;
  const sessionId = params.session?.trim();
  if (!sessionId) redirect("/dashboard/recruiting-fitmap");
  await requirePageSessionAccess(sessionId);
  return <RecruitingDraftsPage />;
}
