#!/usr/bin/env tsx
/**
 * Refuses to continue unless the checked-out commit is the founder-approved
 * release SHA passed in APPROVED_RELEASE_SHA.
 */
import { assertApprovedReleaseSha } from "@/lib/deployment/worker-promotion";
import { resolveGitHeadSha } from "@/lib/deployment/release-sha";

try {
  const approvedSha = process.env.APPROVED_RELEASE_SHA;
  const checkedOutSha = resolveGitHeadSha() ?? undefined;
  assertApprovedReleaseSha({ approvedSha, checkedOutSha });
  console.log(`Checked-out commit ${checkedOutSha} is the approved release.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
