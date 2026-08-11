import { DeploymentReadinessDashboard } from "@/components/deployment/DeploymentReadinessDashboard";
import {
  getDeploymentReadiness,
  getDeploymentRuntimeConfig,
} from "@/lib/deployment";
import { requireOperatorUiPage } from "@/lib/dev/require-operator-ui";

export const dynamic = "force-dynamic";

export default async function DeploymentPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  await requireOperatorUiPage(await searchParams);
  const readiness = getDeploymentReadiness();
  const runtime = getDeploymentRuntimeConfig();

  return (
    <DeploymentReadinessDashboard readiness={readiness} runtime={runtime} />
  );
}
