#!/usr/bin/env tsx
/**
 * Read-only production Clerk class/instance check.
 * Never prints key values, emails, or Clerk user IDs.
 */
import { existsSync } from "node:fs";
import {
  PRODUCTION_RELEASE_ENV_FILE,
  assertLiveClerkPair,
  loadProductionReleaseEnvFile,
  resolveProductionClerkInputs,
} from "@/lib/deployment/load-production-release-env";

function decodePublishableFrontendApi(pk: string): string | null {
  const raw = pk.replace(/^pk_(?:live|test)_/, "");
  try {
    const decoded = Buffer.from(raw, "base64").toString("utf8").replace(/\0/g, "").trim();
    if (!decoded) return null;
    const match = decoded.match(/[a-z0-9.-]+\.(clerk\.accounts\.dev|lcl\.dev|clerk\.com)/i);
    return match?.[0]?.toLowerCase() ?? null;
  } catch {
    return null;
  }
}

async function main() {
  const fileEnv = loadProductionReleaseEnvFile();
  const inputs = resolveProductionClerkInputs(fileEnv);
  console.log(`publishable_class=${inputs.publishableClass}`);
  console.log(`secret_class=${inputs.secretClass}`);
  console.log(`release_env_file_present=${existsSync(PRODUCTION_RELEASE_ENV_FILE)}`);
  if (inputs.publishableClass !== "pk_live" || inputs.secretClass !== "sk_live") {
    console.log("same_production_instance=UNKNOWN");
    console.log("clerk_reachable=NO");
    console.log("CLERK_INPUTS_BLOCKED");
    process.exit(2);
  }
  assertLiveClerkPair(inputs);

  const frontendApi = decodePublishableFrontendApi(inputs.publishableKey);
  const res = await fetch("https://api.clerk.com/v1/instance", {
    headers: { Authorization: `Bearer ${inputs.secretKey}` },
  });
  console.log(`clerk_api_status=${res.status}`);
  if (!res.ok) {
    console.log("same_production_instance=UNKNOWN");
    console.log("clerk_reachable=NO");
    console.log("CLERK_INPUTS_BLOCKED");
    process.exit(2);
  }
  const body = (await res.json()) as {
    environment_type?: string;
    frontend_api?: string;
  };
  const environment = String(body.environment_type ?? "").toLowerCase();
  const instanceFrontend = String(body.frontend_api ?? "").toLowerCase();
  console.log(`clerk_environment=${environment || "unknown"}`);
  const same = Boolean(
    frontendApi &&
      instanceFrontend &&
      (instanceFrontend === frontendApi ||
        instanceFrontend.endsWith(frontendApi) ||
        frontendApi.endsWith(instanceFrontend)),
  );
  console.log(`same_production_instance=${same ? "YES" : "UNKNOWN"}`);
  console.log(`clerk_reachable=YES`);
  if (environment && environment !== "production") {
    console.log("CLERK_INPUTS_BLOCKED environment_not_production");
    process.exit(2);
  }
  console.log("CLERK_INPUTS_OK");
}

main().catch((error) => {
  console.error("CLERK_VALIDATE_FAIL:", error instanceof Error ? error.message.replace(/pk_|sk_/g, "[key]") : "error");
  process.exit(1);
});
