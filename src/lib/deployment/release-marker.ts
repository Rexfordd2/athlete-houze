/**
 * Bake / restore the checked-in release marker used by `/api/healthz`.
 *
 * Production and preview OpenNext builds share this helper so a Worker
 * artifact reports the Git SHA it was packaged from. The tracked file is
 * restored to `null` after packaging (including on failure) so the working
 * tree stays clean. Missing Git metadata yields null — never a fabricated SHA.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";

export const RELEASE_MARKER_RELATIVE_PATH =
  "src/lib/deployment/release-marker.generated.ts";

export function releaseMarkerAbsolutePath(cwd: string = process.cwd()): string {
  return path.join(cwd, RELEASE_MARKER_RELATIVE_PATH);
}

export function renderReleaseMarkerSource(sha: string | null): string {
  const literal = sha ? JSON.stringify(sha) : "null";
  return [
    "/**",
    " * Overwritten by the OpenNext site-build scripts immediately before packaging.",
    " * Runtime health reads this constant from the compiled Worker artifact.",
    " * The checked-in default is null so missing Git metadata never fabricates a SHA.",
    " */",
    `export const BAKED_RELEASE_SHA: string | null = ${literal};`,
    "",
  ].join("\n");
}

export function writeReleaseMarker(
  sha: string | null,
  cwd: string = process.cwd(),
): void {
  writeFileSync(releaseMarkerAbsolutePath(cwd), renderReleaseMarkerSource(sha), "utf8");
}

/**
 * Write `sha` for the duration of `fn`, then restore the tracked null marker.
 * Restoration runs even when `fn` throws.
 */
export function withBakedReleaseMarker<T>(
  sha: string | null,
  fn: () => T,
  cwd: string = process.cwd(),
): T {
  writeReleaseMarker(sha, cwd);
  try {
    return fn();
  } finally {
    writeReleaseMarker(null, cwd);
  }
}
