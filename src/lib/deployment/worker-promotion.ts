/**
 * Production traffic moves only after a version-URL smoke has passed and
 * founder approval is explicit. The incident rollback target stays available
 * when the live deployment cannot be read.
 */
export const KNOWN_GOOD_WORKER_VERSION_ID =
  "e8bb470e-8508-4d1e-a745-e7f096432f00";

export const KNOWN_GOOD_RELEASE_SHA =
  "be7e9a564eee7528d9e4fa92bcf41297aa8be394";

const VERSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

export function rollbackVersionId(input: {
  currentVersionId: string | undefined;
  knownGoodVersionId?: string;
}): string {
  if (input.currentVersionId && VERSION_ID.test(input.currentVersionId)) {
    return input.currentVersionId;
  }
  const knownGood = input.knownGoodVersionId ?? KNOWN_GOOD_WORKER_VERSION_ID;
  if (!VERSION_ID.test(knownGood)) {
    throw new Error("Refusing to promote: no rollback Worker version is available.");
  }
  return knownGood;
}
