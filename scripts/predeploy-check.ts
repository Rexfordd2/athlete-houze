#!/usr/bin/env tsx
import "dotenv/config";
import dotenv from "dotenv";
import { spawnSync } from "node:child_process";

dotenv.config({ path: ".env.local" });

function run(command: string, args: string[]) {
  console.log(`\n> ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run("npm", ["run", "typecheck"]);
run("npm", ["run", "lint"]);
run("npm", ["run", "test"]);
run("npm", ["run", "build"]);

if (process.env.DATABASE_URL) {
  run("npm", ["run", "deployment:smoke"]);
} else {
  console.log("\n> Skipping deployment:smoke — DATABASE_URL not set");
}

console.log("\nPredeploy check complete.");
