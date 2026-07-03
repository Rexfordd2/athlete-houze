import { DeploymentReadinessDashboard } from "@/components/deployment/DeploymentReadinessDashboard";
import {
  getDeploymentReadiness,
  getDeploymentRuntimeConfig,
} from "@/lib/deployment";

export const dynamic = "force-dynamic";

export default async function DeploymentPage() {
  const readiness = getDeploymentReadiness();
  const runtime = getDeploymentRuntimeConfig();

  return (
    <DeploymentReadinessDashboard readiness={readiness} runtime={runtime} />
  );
}
