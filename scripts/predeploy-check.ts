#!/usr/bin/env tsx
import "dotenv/config";
import dotenv from "dotenv";
import { spawnSync } from "node:child_process";

dotenv.config({ path: ".env.local" });

/** Ops/local vars that contaminate Vitest store/engine defaults when inherited. */
const TEST_ISOLATION_KEYS = [
  "RECRUITING_BOARD_SESSION_STORE",
  "RECRUITING_BOARD_STORAGE",
  "RECRUITING_ENGINE_MODE",
  "RECRUITING_ENGINE_SERVICE_URL",
  "RECRUITING_ENGINE_SERVICE_TOKEN",
  "DATABASE_URL",
  "AI_PROVIDER",
  "OPENAI_API_KEY",
  "OPENAI_MODEL",
  "STRICT_AI_PROVIDER",
  "WORKERS_AI_PRIMARY_MODEL",
  "WORKERS_AI_FAST_MODEL",
  "WORKERS_AI_REASONING_MODEL",
  "GUARDIAN_INVITES_ENABLED",
  "RESEND_API_KEY",
] as const;

function run(
  command: string,
  args: string[],
  options?: { isolateTests?: boolean },
) {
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
    process.exit(result.status ?? 1);
  }
}

run("npm", ["run", "typecheck"]);
run("npm", ["run", "lint"]);
run("npm", ["run", "test"], { isolateTests: true });
run("npm", ["run", "build"]);

if (process.env.DATABASE_URL) {
  run("npm", ["run", "deployment:smoke"]);
} else {
  console.log("\n> Skipping deployment:smoke — DATABASE_URL not set");
}

console.log("\nPredeploy check complete.");
