#!/usr/bin/env node
/**
 * Bind founder-approved LEGAL_* values as Worker secrets without printing values.
 * Does not change AUTHENTICATED_WORKFLOW_READY.
 */
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const ROOT = process.cwd();
const ALLOWED = new Set([
  "LEGAL_PRIVACY_VERSION",
  "LEGAL_TERMS_VERSION",
  "LEGAL_DOCUMENTS_EFFECTIVE_AT",
  "LEGAL_APPROVED_AT",
  "LEGAL_APPROVED_BY",
  "LEGAL_APPROVAL_BASIS",
  "LEGAL_PRIVACY_CONTENT_HASH",
  "LEGAL_TERMS_CONTENT_HASH",
  "LEGAL_PRIVACY_DOCUMENT_ID",
  "LEGAL_TERMS_DOCUMENT_ID",
]);

const manifestPath = path.join(
  ROOT,
  "legal_activation",
  "production-legal-manifest.approved.env",
);
const lines = readFileSync(manifestPath, "utf8").split(/\r?\n/);
const pairs = [];
for (const line of lines) {
  const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (!match) continue;
  const key = match[1];
  if (!ALLOWED.has(key)) continue;
  pairs.push({ key, value: match[2] });
}

if (pairs.length !== ALLOWED.size) {
  console.error(
    `STOP expected ${ALLOWED.size} LEGAL_* keys, found ${pairs.length}`,
  );
  process.exit(1);
}

const bulkBody = `${pairs.map((row) => `${row.key}=${row.value}`).join("\n")}\n`;
console.log(
  `binding_keys=${pairs.map((row) => row.key).join(",")}`,
);
for (const row of pairs) {
  console.log(`${row.key}_length=${row.value.length}`);
}

const result = spawnSync("npx", ["wrangler", "secret", "bulk", "--name", "athlete-houze"], {
  input: bulkBody,
  encoding: "utf8",
  shell: process.platform === "win32",
  cwd: ROOT,
});

if (result.stdout) {
  const redacted = result.stdout.replaceAll(bulkBody, "[redacted]");
  for (const row of pairs) {
    if (row.value && redacted.includes(row.value)) {
      console.log("wrangler_stdout_redacted=true");
      break;
    }
  }
  process.stdout.write(
    result.stdout
      .split("\n")
      .filter((line) => !pairs.some((row) => row.value && line.includes(row.value)))
      .join("\n"),
  );
}
if (result.status !== 0) {
  console.error("STOP wrangler secret bulk failed");
  if (result.stderr) {
    process.stderr.write(
      result.stderr
        .split("\n")
        .filter((line) => !pairs.some((row) => row.value && line.includes(row.value)))
        .join("\n"),
    );
  }
  process.exit(result.status ?? 1);
}

console.log("legal_secrets_bound=true");
console.log("authenticated_workflow_ready_unchanged=true");
