import { spawnSync } from "node:child_process";
import {
  parseDeploymentStatus,
  type LiveWorkerVersion,
} from "@/lib/deployment/worker-promotion";

export const WORKER_NAME = "athlete-houze";

/** Read-only: the versions Cloudflare reports for the latest production deployment. */
export function readLiveWorkerVersions(): LiveWorkerVersion[] | undefined {
  const result = spawnSync(
    "npx",
    ["wrangler", "deployments", "status", "--name", WORKER_NAME, "--json"],
    { encoding: "utf8", shell: process.platform === "win32", env: process.env },
  );
  if (result.status !== 0) {
    process.stderr.write(result.stderr ?? "");
    return undefined;
  }
  return parseDeploymentStatus(result.stdout ?? "");
}
