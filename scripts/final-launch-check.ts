#!/usr/bin/env tsx
import "dotenv/config";
import dotenv from "dotenv";
import { spawnSync } from "node:child_process";

dotenv.config({ path: ".env.local" });

interface GateResult {
  name: string;
  status: "pass" | "fail" | "skip";
  detail?: string;
}

/** Ops/local vars that contaminate Vitest store/engine defaults when inherited. */
const TEST_ISOLATION_KEYS = [
  "RECRUITING_BOARD_SESSION_STORE",
  "RECRUITING_BOARD_STORAGE",
  "RECRUITING_ENGINE_MODE",
  "RECRUITING_ENGINE_SERVICE_URL",
  "RECRUITING_ENGINE_SERVICE_TOKEN",
  "DATABASE_URL",
] as const;

function run(
  command: string,
  args: string[],
  options?: { isolateTests?: boolean },
): GateResult {
  console.log(`\n> ${command} ${args.join(" ")}`);
  const env = { ...process.env };
  if (options?.isolateTests) {
    for (const key of TEST_ISOLATION_KEYS) {
      delete env[key];
    }
    env.NODE_ENV = "test";
  }
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env,
  });
  if (result.status !== 0) {
    return {
      name: `${command} ${args.join(" ")}`,
      status: "fail",
      detail: `exit code ${result.status ?? 1}`,
    };
  }
  return { name: `${command} ${args.join(" ")}`, status: "pass" };
}

function main() {
  console.log("Final launch check starting...\n");

  const results: GateResult[] = [];

  // predeploy:check already runs typecheck → lint → isolated test → build.
  // Do not re-run those gates here; nested duplicates amplify Windows FS flakes
  // and double wall-clock time without adding coverage.
  const gates: Array<{
    script: string;
    args: string[];
    isolateTests?: boolean;
  }> = [
    { script: "npm", args: ["run", "predeploy:check"] },
    { script: "npm", args: ["run", "demo:smoke"] },
  ];

  for (const gate of gates) {
    results.push(
      run(gate.script, gate.args, { isolateTests: gate.isolateTests }),
    );
    const last = results[results.length - 1];
    if (last.status === "fail") {
      printSummary(results);
      process.exit(1);
    }
  }

  if (process.env.SITE_URL?.trim()) {
    results.push(run("npm", ["run", "external:qa"]));
  } else {
    results.push({
      name: "external:qa",
      status: "skip",
      detail:
        "SITE_URL not configured — external QA skipped until public URL is set",
    });
    console.log("\n> Skipping external:qa — SITE_URL not configured");
    console.log(
      "  Set SITE_URL to run public URL verification against the deployed demo.",
    );
  }

  printSummary(results);
  const failed = results.some((r) => r.status === "fail");
  process.exit(failed ? 1 : 0);
}

function printSummary(results: GateResult[]) {
  console.log("\n=== Launch Check Summary ===");
  for (const result of results) {
    const icon =
      result.status === "pass" ? "✓" : result.status === "skip" ? "○" : "✗";
    const detail = result.detail ? ` — ${result.detail}` : "";
    console.log(`${icon} ${result.name}${detail}`);
  }
  const passed = results.filter((r) => r.status === "pass").length;
  const skipped = results.filter((r) => r.status === "skip").length;
  const failed = results.filter((r) => r.status === "fail").length;
  console.log(
    `\nTotal: ${passed} passed, ${skipped} skipped, ${failed} failed`,
  );
}

main();
