/**
 * Idempotently create the synthetic P3 QA personas in a Clerk DEVELOPMENT
 * instance. Refuses any key that is not sk_test_. Prints persona labels and
 * outcomes only, never emails, keys, or user IDs.
 *
 *   npx tsx scripts/p3-qa-provision-clerk-users.mts [--env-file <path>]
 */
import { existsSync } from "node:fs";
import dotenv from "dotenv";

const PERSONAS = [
  { label: "athlete", envKey: "E2E_USER_A_EMAIL", firstName: "QA Athlete" },
  { label: "guardian", envKey: "E2E_USER_B_EMAIL", firstName: "QA Guardian" },
  { label: "coach", envKey: "E2E_USER_C_EMAIL", firstName: "QA Coach" },
  { label: "soccer athlete", envKey: "E2E_USER_D_EMAIL", firstName: "QA Soccer" },
  { label: "track athlete", envKey: "E2E_USER_E_EMAIL", firstName: "QA Track" },
] as const;

const envFileFlag = process.argv.indexOf("--env-file");
const envFile = envFileFlag === -1 ? "e2e/.env.clerk.testing.local" : process.argv[envFileFlag + 1];
if (envFile && existsSync(envFile)) {
  dotenv.config({ path: envFile, override: false, quiet: true });
}

const secret = process.env.CLERK_SECRET_KEY?.trim() ?? "";
if (!secret.startsWith("sk_test_")) {
  console.error("refused: CLERK_SECRET_KEY must be a development key (sk_test_)");
  process.exit(1);
}

async function clerk(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`https://api.clerk.com/v1${path}`, {
    ...init,
    headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
  });
}

let failed = false;
for (const persona of PERSONAS) {
  const email = process.env[persona.envKey]?.trim();
  if (!email) {
    console.log(`${persona.label}: skipped, ${persona.envKey} is not set`);
    continue;
  }
  if (!/\+clerk_test@/i.test(email)) {
    console.log(`${persona.label}: refused, not a +clerk_test address`);
    failed = true;
    continue;
  }
  const lookup = await clerk(`/users?email_address=${encodeURIComponent(email)}&limit=2`);
  if (!lookup.ok) {
    console.log(`${persona.label}: lookup failed (${lookup.status})`);
    failed = true;
    continue;
  }
  const found = (await lookup.json()) as unknown[];
  if (found.length > 0) {
    console.log(`${persona.label}: present`);
    continue;
  }
  const created = await clerk("/users", {
    method: "POST",
    body: JSON.stringify({
      email_address: [email],
      first_name: persona.firstName,
      last_name: "Lane",
      skip_password_requirement: true,
      public_metadata: { synthetic_test_data: true },
    }),
  });
  console.log(`${persona.label}: ${created.ok ? "created" : `create failed (${created.status})`}`);
  if (!created.ok) failed = true;
}
process.exit(failed ? 1 : 0);
