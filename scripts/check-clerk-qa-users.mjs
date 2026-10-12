/**
 * Read-only synthetic Clerk identity preflight. Does not create accounts or
 * reveal user IDs, emails, cookies, keys, or user data.
 *
 * Optional local run: reports INCOMPLETE without configuration.
 * Required acceptance: AH_AUTHENTICATED_ACCEPTANCE=required
 * Fail closed on absent/distinctness failures and anything other than a Clerk
 * development instance. Never calls a live Clerk instance.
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

loadEnvFile("e2e/.env.clerk.testing.local");
loadEnvFile(".env.clerk.testing.local");
loadEnvFile(".env.local");
loadEnvFile(".dev.vars");

const required = ["required", "true", "1"].includes(
  (process.env.AH_AUTHENTICATED_ACCEPTANCE ?? "").toLowerCase(),
);
const emails = [
  process.env.E2E_USER_A_EMAIL ?? process.env.CLERK_TEST_USER_A_EMAIL ?? "",
  process.env.E2E_USER_B_EMAIL ?? process.env.CLERK_TEST_USER_B_EMAIL ?? "",
  process.env.E2E_USER_C_EMAIL ?? process.env.CLERK_TEST_USER_C_EMAIL ?? "",
].map(v => v.trim());
const secret = process.env.CLERK_SECRET_KEY?.trim() ?? "";
const publishable = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() ??
  process.env.CLERK_PUBLISHABLE_KEY?.trim() ?? "";
const validEmails = emails.every(Boolean) &&
  new Set(emails.map(x => x.toLowerCase())).size === 3;
const testClerk = secret.startsWith("sk_test_") && publishable.startsWith("pk_test_");
const safePreview = process.env.PREVIEW_DATABASE_ASSERTION === "confirmed_non_production";

console.log("qa_emails_distinct_and_configured=" + validEmails);
console.log("qa_development_clerk_keys_configured=" + testClerk);
console.log("qa_preview_assertion_configured=" + safePreview);

if (!validEmails || !testClerk || !safePreview) {
  console.log("RESULT: " + (required ? "NO-GO" : "INCOMPLETE"));
  if (required) process.exitCode = 1;
} else {
  async function lookup(email) {
    const url = new URL("https://api.clerk.com/v1/users");
    url.searchParams.set("limit", "5");
    url.searchParams.set("email_address", email);
    try {
      const res = await fetch(url, {
        headers: { Authorization: "Bearer " + secret },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return null;
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length !== 1 ||
          typeof rows[0]?.id !== "string") return null;
      return rows[0].id;
    } catch {
      return null;
    }
  }

  const ids = await Promise.all(emails.map(lookup));
  const distinct = ids.every(Boolean) && new Set(ids).size === 3;
  console.log("qa_three_development_accounts_verified=" + distinct);
  console.log("RESULT: " + (distinct ? "PASS" : required ? "NO-GO" : "INCOMPLETE"));
  if (required && !distinct) process.exitCode = 1;
}
