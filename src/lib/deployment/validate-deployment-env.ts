import { getDeploymentRuntimeConfig } from "./deployment-env";
import { getDeploymentReadiness } from "./get-deployment-readiness";
import { assertNoSecretLeak, redactRuntimeConfig } from "./redact-runtime-config";
import type { RedactedRuntimeConfig } from "./types";

export interface ValidateDeploymentEnvResult {
  valid: boolean;
  readiness: ReturnType<typeof getDeploymentReadiness>;
  config: RedactedRuntimeConfig;
}

export function validateDeploymentEnv(): ValidateDeploymentEnvResult {
  const config = getDeploymentRuntimeConfig();
  const redacted = redactRuntimeConfig(config);
  const readiness = getDeploymentReadiness();
  assertNoSecretLeak(redacted, "deployment env");
  assertNoSecretLeak(readiness, "deployment readiness");
  return {
    valid: readiness.blockers.length === 0,
    readiness,
    config: redacted,
  };
}
