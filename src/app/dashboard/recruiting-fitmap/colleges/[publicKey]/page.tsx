import { CollegeInstitutionClient } from "@/components/fitmap/experience/CollegeInstitutionClient";

export const dynamic = "force-dynamic";

export default async function CollegeInstitutionPage({
  params,
}: {
  params: Promise<{ publicKey: string }>;
}) {
  const { publicKey } = await params;
  return <CollegeInstitutionClient publicKey={decodeURIComponent(publicKey)} />;
}
