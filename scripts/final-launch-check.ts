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

function run(command: string, args: string[]): GateResult {
  console.log(`\n> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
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

  const gates: Array<{ script: string; args: string[] }> = [
    { script: "npm", args: ["run", "typecheck"] },
    { script: "npm", args: ["run", "lint"] },
    { script: "npm", args: ["run", "test"] },
    { script: "npm", args: ["run", "build"] },
    { script: "npm", args: ["run", "demo:smoke"] },
    { script: "npm", args: ["run", "predeploy:check"] },
  ];

  for (const gate of gates) {
    results.push(run(gate.script, gate.args));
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
      detail: "SITE_URL not configured — external QA skipped until public URL is set",
    });
    console.log("\n> Skipping external:qa — SITE_URL not configured");
    console.log("  Set SITE_URL to run public URL verification against the deployed demo.");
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
