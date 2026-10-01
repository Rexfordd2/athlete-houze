/**
 * Identity checks for `npm run smoke:preview`.
 * A 200 from /api/healthz is not acceptance of the built revision.
 */
import {
  FULL_GIT_SHA_RE,
  normalizeReleaseSha,
} from "./release-sha";

export interface PreviewHealthIdentity {
  appMode: string;
  dbConfigured: boolean;
  dbReachable: boolean;
  releaseSha: string;
}

export function readPreviewHealthIdentity(
  body: string,
  builtSha: string | null,
): { ok: true; identity: PreviewHealthIdentity } | { ok: false; reason: string } {
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(body) as Record<string, unknown>;
  } catch {
    return { ok: false, reason: "healthz did not return JSON" };
  }

  const appMode = payload.appMode;
  if (appMode !== "preview" && appMode !== "preview_readonly") {
    return {
      ok: false,
      reason: `healthz appMode must be preview (got ${String(appMode)})`,
    };
  }
  if (payload.dbConfigured !== true || payload.dbReachable !== true) {
    return {
      ok: false,
      reason: "healthz must report a reachable isolated database",
    };
  }

  const served = normalizeReleaseSha(payload.releaseSha);
  const built = normalizeReleaseSha(builtSha);
  if (!served || !FULL_GIT_SHA_RE.test(served)) {
    return {
      ok: false,
      reason: "healthz releaseSha is missing or not a full Git SHA",
    };
  }
  if (!built) {
    return {
      ok: false,
      reason: "local Git HEAD SHA is unavailable for comparison",
    };
  }
  if (served !== built) {
    return {
      ok: false,
      reason: `healthz releaseSha ${served} does not match this checkout ${built}`,
    };
  }

  return {
    ok: true,
    identity: {
      appMode,
      dbConfigured: true,
      dbReachable: true,
      releaseSha: served,
    },
  };
}
