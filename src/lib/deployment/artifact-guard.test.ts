import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

  it("keeps every rule keyed and documented", () => {
    for (const rule of FORBIDDEN_ARTIFACT_RULES) {
      expect(rule.key).toMatch(/^[a-z0-9_]+$/);
      expect(rule.reason.length).toBeGreaterThan(0);
    }
    const keys = FORBIDDEN_ARTIFACT_RULES.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
