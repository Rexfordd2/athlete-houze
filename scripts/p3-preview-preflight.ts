/**
 * P3 Athlete Houze Preview preflight. Prints check names, never values.
 *
 *   tsx scripts/p3-preview-preflight.ts [--p3-env-file=.env.p3.preview.local]
 *   tsx scripts/p3-preview-preflight.ts --hosted   (also reads /api/healthz)
 *
 * The env file is a private copy of the branch-scoped Preview values, made
 * before they are entered in Vercel. `--hosted` performs one unauthenticated
 * GET with the automation bypass header against PLAYWRIGHT_BASE_URL; it is a
 * later-stage check and is not a substitute for browser acceptance.
 *
 * Exit 0 PASS, 1 FAIL, 3 BLOCKED (no private values available).
 */
import { existsSync, readFileSync } from "node:fs";
import dotenv from "dotenv";
import {
  p3HostedHealthFailures,
  p3PlaywrightTargetFailures,
  p3PreviewEnvFailures,
  p3SecretFingerprint,
} from "@/lib/deployment/p3-preview-isolation";
import { vercelProtectionBypassHeaders } from "@/lib/deployment/vercel-protection-bypass";

const DEFAULT_FILE = ".env.p3.preview.local";

function arg(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

function report(label: string, failures: string[]): boolean {
  console.log(`${label}: ${failures.length === 0 ? "PASS" : "FAIL"}`);
  for (const failure of failures) console.log(`  - ${failure}`);
  return failures.length === 0;
}

async function main() {
  const file = arg("p3-env-file") ?? DEFAULT_FILE;
  if (!existsSync(file)) {
    console.log(`P3_PREFLIGHT_BLOCKED: ${file} not found. Copy .env.p3.preview.example and fill it privately.`);
    process.exit(3);
  }
  const env: Record<string, string | undefined> = dotenv.parse(readFileSync(file));

  let ok = report("athlete-houze preview variables", p3PreviewEnvFailures(env));
  if (env.APP_REPORT_HMAC_SECRET?.trim()) {
    console.log(`  APP_REPORT_HMAC_SECRET fingerprint: ${p3SecretFingerprint(env.APP_REPORT_HMAC_SECRET)}`);
    console.log("  Vanta ATHLETE_HOUZE_REPORT_HMAC_SECRET must show the same fingerprint.");
  }

  if (process.argv.includes("--hosted")) {
    const target = { ...env, ...process.env };
    ok = report("playwright target", p3PlaywrightTargetFailures(target)) && ok;
    if (ok) {
      const base = target.PLAYWRIGHT_BASE_URL!.trim();
      const url = new URL("/api/healthz", base).toString();
      const response = await fetch(url, {
        redirect: "manual",
        headers: { Accept: "application/json", ...vercelProtectionBypassHeaders(url, target) },
      });
      console.log(`hosted /api/healthz: HTTP ${response.status}`);
      const body = response.headers.get("content-type")?.includes("json")
        ? await response.json().catch(() => null)
        : null;
      ok = report("hosted health", p3HostedHealthFailures(body, target.P3_EXPECTED_RELEASE_SHA ?? "")) && ok;
    }
  } else {
    console.log("hosted health: NOT RUN (pass --hosted after the founder-approved redeploy)");
  }

  console.log(ok ? "P3_PREFLIGHT_PASS" : "P3_PREFLIGHT_FAIL");
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error("P3_PREFLIGHT_FAIL:", error instanceof Error ? error.name : "error");
  process.exit(1);
});
