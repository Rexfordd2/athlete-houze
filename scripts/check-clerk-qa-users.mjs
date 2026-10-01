/**
 * Local-only: confirm two QA emails are set and, if CLERK_SECRET_KEY exists,
 * whether Clerk has two distinct user IDs. Never prints emails, secrets, or IDs.
 */
import { existsSync, readFileSync } from "node:fs";

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  for (const line of readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
  }
}

loadEnvFile(".env.clerk.testing.local");
loadEnvFile(".env.local");
loadEnvFile(".dev.vars");

const emailA = process.env.E2E_USER_A_EMAIL?.trim() ?? "";
const emailB = process.env.E2E_USER_B_EMAIL?.trim() ?? "";
const secret = process.env.CLERK_SECRET_KEY?.trim() ?? "";

console.log(`emails_configured=${Boolean(emailA && emailB)}`);
console.log(
  `emails_distinct=${Boolean(emailA && emailB && emailA.toLowerCase() !== emailB.toLowerCase())}`,
);
console.log(`clerk_secret_present=${Boolean(secret)}`);

if (!secret || !emailA || !emailB) {
  process.exit(0);
}

async function lookup(email) {
  const url = new URL("https://api.clerk.com/v1/users");
  url.searchParams.set("limit", "5");
  url.searchParams.set("email_address", email);
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${secret}` },
  });
  if (!res.ok) return { ok: false, status: res.status, ids: [] };
  const data = (await res.json()) ;
  const rows = Array.isArray(data) ? data : [];
  return {
    ok: true,
    status: res.status,
    ids: rows.map((row) => row.id).filter(Boolean),
  };
}

const [userA, userB] = await Promise.all([lookup(emailA), lookup(emailB)]);
console.log(`user_a_lookup_ok=${userA.ok} status=${userA.status} count=${userA.ids.length}`);
console.log(`user_b_lookup_ok=${userB.ok} status=${userB.status} count=${userB.ids.length}`);
const idA = userA.ids[0] ?? "";
const idB = userB.ids[0] ?? "";
console.log(`user_a_present=${Boolean(idA)}`);
console.log(`user_b_present=${Boolean(idB)}`);
console.log(`user_ids_distinct=${Boolean(idA && idB && idA !== idB)}`);
