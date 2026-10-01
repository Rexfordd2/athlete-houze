import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path, { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  FORBIDDEN_ARTIFACT_RULES,
  describeFinding,
  scanArtifactForForbiddenPaths,
  scrubForbiddenArtifactPaths,
} from "./artifact-guard";

const repoRoot = process.cwd();

/**
 * Sentinels are synthetic and contain no real athlete information. They mirror
 * the shape of operator-only paths that must never reach a Worker package.
 */
const SENTINEL_ROWS =
  "athlete_id,position,grad_year,notes\nSENTINEL-DO-NOT-SHIP,QB,2099,synthetic guard sentinel\n";

let artifactRoot: string;

const SKIP_DIR_NAMES = new Set(["node_modules", ".git", ".next", "coverage"]);

/** Repository paths, relative to `root`, optionally filtered by extension. */
function walkRepo(root: string, match?: RegExp): string[] {
  const out: string[] = [];
  const stack: string[] = [root];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of readdirSync(current)) {
      if (SKIP_DIR_NAMES.has(entry)) continue;
      const full = path.join(current, entry);
      if (statSync(full).isDirectory()) {
        stack.push(full);
      } else if (!match || match.test(entry)) {
        out.push(path.relative(root, full).split(path.sep).join("/"));
      }
    }
  }
  return out;
}

function writeSentinel(relativePath: string, contents = SENTINEL_ROWS) {
  const full = path.join(artifactRoot, relativePath);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, contents, "utf8");
  return full;
}

describe("deployment artifact guard", () => {
  beforeEach(() => {
    artifactRoot = mkdtempSync(path.join(tmpdir(), "ah-artifact-guard-"));
  });

  afterEach(() => {
    rmSync(artifactRoot, { recursive: true, force: true });
  });

  it("passes a package that contains only ordinary build output", () => {
    writeSentinel("server-functions/default/index.mjs", "export default 1;\n");
    writeSentinel("assets/_next/static/chunk.js", "console.log(1);\n");
    // Vendored packages legitimately ship their own tools/ directories.
    writeSentinel(
      "server-functions/default/node_modules/some-pkg/tools/helper.js",
      "module.exports = 1;\n",
    );

    const result = scanArtifactForForbiddenPaths(artifactRoot);
    expect(result.forbidden).toEqual([]);
    expect(result.filesScanned).toBeGreaterThan(0);
  });

  it("flags an emptied tools/ shell left behind by a partial scrub", () => {
    mkdirSync(join(artifactRoot, "server-functions/default/tools"), {
      recursive: true,
    });

    const result = scanArtifactForForbiddenPaths(artifactRoot);
    expect(result.forbidden.map((f) => f.key)).toContain("engine_workspace");
  });

  it("detects a synthetic athlete-intake sentinel anywhere in the package", () => {
    writeSentinel(
      "server-functions/default/tools/football-contact-engine/data/athletes/web_sentinel.csv",
    );

    const result = scanArtifactForForbiddenPaths(artifactRoot);
    expect(result.forbidden.length).toBeGreaterThan(0);
    const keys = new Set(result.forbidden.map((f) => f.key));
    expect(keys.has("engine_workspace")).toBe(true);
    expect(keys.has("athlete_intake_dir")).toBe(true);
    expect(keys.has("athlete_intake_csv")).toBe(true);
  });

  it("detects athlete intake CSVs even without the engine directory structure", () => {
    writeSentinel("server-functions/default/misc/web_sentinel.csv");
    writeSentinel("server-functions/default/misc/job_sentinel.csv");

    const result = scanArtifactForForbiddenPaths(artifactRoot);
    const matched = result.forbidden.filter((f) => f.key === "athlete_intake_csv");
    expect(matched).toHaveLength(2);
  });

  it("detects local env files and the session data store", () => {
    writeSentinel("server-functions/default/.env.local", "EXAMPLE=1\n");
    writeSentinel("server-functions/default/.env.preview.local", "EXAMPLE=1\n");
    writeSentinel(
      "server-functions/default/e2e/.env.clerk.testing.local",
      "EXAMPLE=1\n",
    );
    writeSentinel("server-functions/default/.dev.vars", "EXAMPLE=1\n");
    writeSentinel("server-functions/default/.data/session.json", "{}\n");

    const keys = new Set(
      scanArtifactForForbiddenPaths(artifactRoot).forbidden.map((f) => f.key),
    );
    expect(keys.has("local_env_file")).toBe(true);
    expect(keys.has("session_data_store")).toBe(true);
  });

  it("scrubs every forbidden path and leaves a clean package", () => {
    writeSentinel(
      "server-functions/default/tools/football-contact-engine/data/athletes/web_sentinel.csv",
    );
    writeSentinel("server-functions/default/.data/session.json", "{}\n");
    const keep = writeSentinel(
      "server-functions/default/index.mjs",
      "export default 1;\n",
    );

    const removed = scrubForbiddenArtifactPaths(artifactRoot);
    expect(removed.length).toBeGreaterThan(0);

    const after = scanArtifactForForbiddenPaths(artifactRoot);
    expect(after.forbidden).toEqual([]);
    // Legitimate build output must survive the scrub.
    expect(readFileSync(keep, "utf8")).toContain("export default 1;");
  });

  it("reports source maps as advisory rather than blocking", () => {
    writeSentinel("server-functions/default/index.mjs.map", "{}\n");

    const result = scanArtifactForForbiddenPaths(artifactRoot);
    expect(result.forbidden).toEqual([]);
    expect(result.advisory.map((f) => f.key)).toContain("source_map");
  });

  it("never includes file contents in a finding description", () => {
    writeSentinel(
      "server-functions/default/data/athletes/web_sentinel.csv",
      "athlete_id,secret_value\nSENTINEL,NEVER-PRINT-THIS\n",
    );

    const findings = scanArtifactForForbiddenPaths(artifactRoot).forbidden;
    expect(findings.length).toBeGreaterThan(0);

    for (const finding of findings) {
      expect(describeFinding(finding)).not.toContain("NEVER-PRINT-THIS");
    }

    const csvFinding = findings.find((f) => f.key === "athlete_intake_csv");
    expect(describeFinding(csvFinding!)).toContain("web_sentinel.csv");
  });

  it("production build and deploy scripts fail closed on any finding", () => {
    const buildScript = readFileSync(
      path.join(repoRoot, "scripts/build-sites.ts"),
      "utf8",
    );
    const deployScript = readFileSync(
      path.join(repoRoot, "scripts/deploy-sites.ts"),
      "utf8",
    );

    for (const script of [buildScript, deployScript]) {
      expect(script).toContain("scanArtifactForForbiddenPaths");
      expect(script).toContain("scrubForbiddenArtifactPaths");
      expect(script).toContain("process.exit(1)");
    }
  });

  /**
   * The engine workspace is tracked in git, so exclusion alone is not the
   * defense. These assertions cover the three ways engine outputs could reach a
   * customer: the public asset directory, the client bundle, and the packaged
   * deployment artifact.
   */
  it("engine outputs cannot reach public/, the client bundle, or a deployment artifact", { timeout: 45_000 }, () => {
    // 1. `public/` is served verbatim, so nothing from the engine may live there.
    const publicFiles = walkRepo(path.join(repoRoot, "public"));
    expect(publicFiles.length).toBeGreaterThan(0);
    for (const relative of publicFiles) {
      expect(relative).not.toMatch(/football-contact-engine|(^|\/)outputs\//i);
      expect(relative).not.toMatch(/\.(csv|zip|log|bak)$/i);
    }

    // 2. No runtime module imports the engine workspace, so it cannot be
    //    bundled into a client chunk or a server function.
    for (const relative of walkRepo(path.join(repoRoot, "src"), /\.tsx?$/)) {
      const contents = readFileSync(path.join(repoRoot, "src", relative), "utf8");
      expect(
        contents,
        `src/${relative} must not import the engine workspace`,
      ).not.toMatch(/from\s+["'][^"']*(?:tools\/football-contact-engine|\/outputs\/)/);
    }

    // 3. Tracing exclusion stays in place, and the packaged artifact is still
    //    scanned and scrubbed even if tracing lets something through.
    const config = readFileSync(path.join(repoRoot, "next.config.ts"), "utf8");
    expect(config).toContain("outputFileTracingExcludes");
    expect(config).toContain("./tools/**/*");
    expect(config).toContain("./tools/football-contact-engine/**/*");

    const engineOutput = writeSentinel(
      "server-functions/default/tools/football-contact-engine/outputs/report.csv",
    );
    expect(engineOutput).toContain("report.csv");
    const keys = new Set(
      scanArtifactForForbiddenPaths(artifactRoot).forbidden.map((f) => f.key),
    );
    expect(keys.has("engine_workspace")).toBe(true);
    expect(keys.has("engine_outputs")).toBe(true);
    expect(scanArtifactForForbiddenPaths(artifactRoot).forbidden.length).toBeGreaterThan(0);

    scrubForbiddenArtifactPaths(artifactRoot);
    expect(scanArtifactForForbiddenPaths(artifactRoot).forbidden).toEqual([]);
  });

  it("keeps every rule keyed and documented", () => {
    for (const rule of FORBIDDEN_ARTIFACT_RULES) {
      expect(rule.key).toMatch(/^[a-z0-9_]+$/);
      expect(rule.reason.length).toBeGreaterThan(0);
    }
    const keys = FORBIDDEN_ARTIFACT_RULES.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
