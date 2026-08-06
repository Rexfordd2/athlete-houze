/**
 * Deployment artifact privacy guard.
 *
 * `outputFileTracingExcludes` does not reliably keep operator-only trees out of
 * the OpenNext package, so the packaged output is scanned directly before any
 * production build or deploy is allowed to finish.
 *
 * Scope is deliberately wider than the original `tools/` check: athlete intake
 * data, engine outputs, local env files and the recruiting-board session store
 * must never ship inside a Worker package either.
 */
import { readdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";

export const OPEN_NEXT_DIR = ".open-next";

export interface ForbiddenArtifactRule {
  /** Stable identifier used in build output and tests. */
  key: string;
  /** Why the path must never ship. */
  reason: string;
  /** Receives a POSIX-style path relative to the scanned root. */
  matches: (relativePosixPath: string) => boolean;
}

export interface ArtifactFinding {
  key: string;
  reason: string;
  /** POSIX-style path relative to the scanned root. */
  relativePath: string;
}

export interface ArtifactScanResult {
  /** Paths that must terminate the build or deploy. */
  forbidden: ArtifactFinding[];
  /** Paths worth reporting that do not by themselves block a release. */
  advisory: ArtifactFinding[];
  filesScanned: number;
}

/**
 * The repository's `tools/` tree is operator-only in its entirety, so match the
 * directory itself rather than just the engine inside it. Scrubbing only the
 * engine leaves an empty `tools/` shell that still trips the preview packaging
 * check. Vendored tools directories inside node_modules are legitimate and exempt.
 */
const ENGINE_WORKSPACE = /(^|\/)tools(\/|$)/;
/** Engine workspace can also be traced without its `tools/` parent segment. */
const ENGINE_WORKSPACE_BARE = /(^|\/)football-contact-engine(\/|$)/;
const VENDORED = /(^|\/)node_modules(\/|$)/;
const ATHLETE_DATA_DIR = /(^|\/)data\/athletes(\/|$)/;
const ATHLETE_INTAKE_CSV = /(^|\/)(web|job|current_athlete)_[^/]*\.csv$/i;
const ENGINE_OUTPUTS = /(^|\/)outputs\/.*\.(csv|zip|log|bak)$/i;
const LOCAL_ENV_FILE = /(^|\/)(\.env(\.[^/]*)?|\.dev\.vars(\.[^/]*)?)$/;
const SESSION_DATA_STORE = /(^|\/)\.data(\/|$)/;
const PROGRAM_REGISTRY_SNAPSHOT = /(^|\/)program_registry\/snapshots\/[^/]+\.html$/i;

export const FORBIDDEN_ARTIFACT_RULES: ForbiddenArtifactRule[] = [
  {
    key: "engine_workspace",
    reason: "operator-only tools/ workspace",
    matches: (p) =>
      !VENDORED.test(p) &&
      (ENGINE_WORKSPACE.test(p) || ENGINE_WORKSPACE_BARE.test(p)),
  },
  {
    key: "athlete_intake_dir",
    reason: "athlete intake directory",
    matches: (p) => ATHLETE_DATA_DIR.test(p),
  },
  {
    key: "athlete_intake_csv",
    reason: "athlete intake CSV",
    matches: (p) => ATHLETE_INTAKE_CSV.test(p),
  },
  {
    key: "engine_outputs",
    reason: "generated engine output/report data",
    matches: (p) => ENGINE_OUTPUTS.test(p),
  },
  {
    key: "program_registry_snapshot",
    reason: "large scraped registry snapshot",
    matches: (p) => PROGRAM_REGISTRY_SNAPSHOT.test(p),
  },
  {
    key: "local_env_file",
    reason: "local environment/secret file",
    matches: (p) => LOCAL_ENV_FILE.test(p),
  },
  {
    key: "session_data_store",
    reason: "local recruiting-board session store",
    matches: (p) => SESSION_DATA_STORE.test(p),
  },
];

/** Reported, not blocking: source maps can expose server internals. */
const ADVISORY_RULES: ForbiddenArtifactRule[] = [
  {
    key: "source_map",
    reason: "source map in deployment package",
    matches: (p) => p.endsWith(".js.map") || p.endsWith(".mjs.map"),
  },
];

function toPosix(relativePath: string): string {
  return relativePath.split(path.sep).join("/");
}

function walk(root: string, onFile: (relativePosix: string) => void): number {
  let count = 0;
  const stack: string[] = [root];

  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: string[];
    try {
      entries = readdirSync(current);
    } catch {
      continue;
    }

    for (const entry of entries) {
      const full = path.join(current, entry);
      let isDirectory: boolean;
      try {
        isDirectory = statSync(full).isDirectory();
      } catch {
        continue;
      }

      const relative = toPosix(path.relative(root, full));
      if (isDirectory) {
        // Directories are matched too so an empty forbidden tree is still caught.
        onFile(relative);
        stack.push(full);
      } else {
        count += 1;
        onFile(relative);
      }
    }
  }

  return count;
}

/**
 * Scan a packaged artifact directory for content that must never be deployed.
 * `artifactRoot` is the directory to scan (normally `<repo>/.open-next`).
 */
export function scanArtifactForForbiddenPaths(
  artifactRoot: string,
): ArtifactScanResult {
  const forbidden: ArtifactFinding[] = [];
  const advisory: ArtifactFinding[] = [];
  const seen = new Set<string>();

  const filesScanned = walk(artifactRoot, (relativePath) => {
    for (const rule of FORBIDDEN_ARTIFACT_RULES) {
      if (!rule.matches(relativePath)) continue;
      const dedupeKey = `${rule.key}:${relativePath}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      forbidden.push({
        key: rule.key,
        reason: rule.reason,
        relativePath,
      });
    }
    for (const rule of ADVISORY_RULES) {
      if (!rule.matches(relativePath)) continue;
      advisory.push({
        key: rule.key,
        reason: rule.reason,
        relativePath,
      });
    }
  });

  return { forbidden, advisory, filesScanned };
}

/**
 * Remove forbidden trees from a packaged artifact.
 * Returns the paths removed, relative to `artifactRoot`.
 */
export function scrubForbiddenArtifactPaths(artifactRoot: string): string[] {
  const removed: string[] = [];

  for (let pass = 0; pass < 20; pass += 1) {
    const { forbidden } = scanArtifactForForbiddenPaths(artifactRoot);
    if (forbidden.length === 0) break;

    // Remove shallowest paths first so nested findings disappear with the tree.
    const target = forbidden
      .slice()
      .sort(
        (a, b) =>
          a.relativePath.split("/").length - b.relativePath.split("/").length,
      )[0]!;

    rmSync(path.join(artifactRoot, target.relativePath), {
      recursive: true,
      force: true,
    });
    removed.push(target.relativePath);
  }

  return removed;
}

/** Human-readable single-line summary. Never includes file contents. */
export function describeFinding(finding: ArtifactFinding): string {
  return `[${finding.key}] ${finding.reason}: ${finding.relativePath}`;
}
