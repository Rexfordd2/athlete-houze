/**
 * Production traffic moves only after a version-URL smoke has passed and
 * founder approval is explicit. The rollback target is the Worker version
 * Cloudflare reports at 100% of traffic, and it must equal the version the
 * founder confirmed. There is no hard-coded fallback: if the live deployment
 * cannot be read, promotion stops and traffic stays where it is.
 */
const VERSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RELEASE_SHA = /^[0-9a-f]{40}$/;

export type LiveWorkerVersion = { versionId: string; percentage: number };

export function assertPromotionAllowed(input: {
  promoteApproved: string | undefined;
  versionSmokePassed: boolean;
  versionId: string | undefined;
}): void {
  if (input.promoteApproved !== "true") {
    throw new Error(
      "Refusing to promote: founder approval is not set. Traffic stays on the current Worker.",
    );
  }
  if (input.versionSmokePassed !== true) {
    throw new Error(
      "Refusing to promote: the Cloudflare version URL smoke has not passed.",
    );
  }
  if (!input.versionId || !VERSION_ID.test(input.versionId)) {
    throw new Error("Refusing to promote: Worker version id is missing.");
  }
}

/** Parses `wrangler deployments status --json`. Returns undefined when unreadable. */
export function parseDeploymentStatus(stdout: string): LiveWorkerVersion[] | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return undefined;
  }
  const versions = (parsed as { versions?: unknown })?.versions;
  if (!Array.isArray(versions) || versions.length === 0) return undefined;
  const live: LiveWorkerVersion[] = [];
  for (const entry of versions) {
    const versionId = (entry as { version_id?: unknown })?.version_id;
    const percentage = (entry as { percentage?: unknown })?.percentage;
    if (typeof versionId !== "string" || typeof percentage !== "number") return undefined;
    live.push({ versionId, percentage });
  }
  return live;
}

/** The single Worker version serving all production traffic, or an error. */
export function liveProductionVersionId(live: LiveWorkerVersion[] | undefined): string {
  if (!live) {
    throw new Error(
      "Refusing to continue: the live Worker deployment could not be read. Traffic stays on the current Worker.",
    );
  }
  const full = live.filter((version) => version.percentage === 100);
  if (live.length !== 1 || full.length !== 1 || !VERSION_ID.test(full[0].versionId)) {
    const split = live.map((version) => `${version.versionId}@${version.percentage}%`).join(", ");
    throw new Error(
      `Refusing to continue: production traffic is not on exactly one Worker version (${split}).`,
    );
  }
  return full[0].versionId;
}

export function rollbackVersionId(input: {
  live: LiveWorkerVersion[] | undefined;
  confirmedVersionId: string | undefined;
}): string {
  const confirmed = input.confirmedVersionId?.trim() ?? "";
  if (!VERSION_ID.test(confirmed)) {
    throw new Error(
      "Refusing to promote: the confirmed live rollback Worker version id is missing or malformed.",
    );
  }
  const liveVersionId = liveProductionVersionId(input.live);
  if (liveVersionId.toLowerCase() !== confirmed.toLowerCase()) {
    throw new Error(
      `Refusing to promote: live Worker version ${liveVersionId} is not the confirmed rollback version ${confirmed}.`,
    );
  }
  return liveVersionId;
}

export function assertApprovedReleaseSha(input: {
  approvedSha: string | undefined;
  checkedOutSha: string | undefined;
}): void {
  const approved = input.approvedSha?.trim() ?? "";
  const checkedOut = input.checkedOutSha?.trim() ?? "";
  if (!RELEASE_SHA.test(approved)) {
    throw new Error("Refusing to release: the approved release SHA must be a full 40-character commit id.");
  }
  if (approved !== checkedOut) {
    throw new Error(
      `Refusing to release: checked-out commit ${checkedOut || "unknown"} is not the approved ${approved}.`,
    );
  }
}
