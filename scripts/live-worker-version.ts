#!/usr/bin/env tsx
/**
 * Read-only. Prints the Worker version serving 100% of production traffic.
 * Fails when Cloudflare cannot be read, when traffic is split, or when
 * CONFIRMED_ROLLBACK_VERSION_ID is set and differs from the live version.
 * It never changes traffic.
 */
import { liveProductionVersionId, rollbackVersionId } from "@/lib/deployment/worker-promotion";
import { WORKER_NAME, readLiveWorkerVersions } from "./cloudflare-deployment-status";

function main() {
  const live = readLiveWorkerVersions();
  const versionId = liveProductionVersionId(live);
  console.log(`Live production Worker version ${versionId} (${WORKER_NAME}, 100% of traffic)`);
  const confirmed = process.env.CONFIRMED_ROLLBACK_VERSION_ID?.trim();
  if (confirmed) {
    rollbackVersionId({ live, confirmedVersionId: confirmed });
    console.log(`Matches the confirmed rollback version ${confirmed}`);
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
