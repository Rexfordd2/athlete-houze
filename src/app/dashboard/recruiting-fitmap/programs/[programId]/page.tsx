import { RecruitingFitMapProgramClient } from "@/components/fitmap/experience/RecruitingFitMapClient";

export const dynamic = "force-dynamic";

export default async function RecruitingFitMapProgramPage({
  params,
}: {
  params: Promise<{ programId: string }>;
}) {
  const { programId } = await params;
  return <RecruitingFitMapProgramClient programId={programId} />;
}
