#!/usr/bin/env node
/**
 * Copy founder-approved candidate files byte-for-byte into src/legal
 * and emit a generated TS module. Exit 1 if SHA-256 does not match.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";

const ROOT = process.cwd();
const EXPECTED_PRIVACY =
  "28990c8848f89a6778ad284018ca7b60dba667107ed6e4ac53d22298df418598";
const EXPECTED_TERMS =
  "d1bfa4c6ee2847820f379df7ef009a22de3e0bb2ccd5bd3d80a25aa53acc2ae2";

function sha256Utf8(body) {
  return createHash("sha256").update(body, "utf8").digest("hex");
}

function sha256Bytes(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

const privacySrc = path.join(ROOT, "legal_activation", "privacy-policy.candidate.txt");
const termsSrc = path.join(ROOT, "legal_activation", "terms-of-use.candidate.txt");
const destDir = path.join(ROOT, "src", "legal");
mkdirSync(destDir, { recursive: true });
const privacyDest = path.join(destDir, "privacy-policy.txt");
const termsDest = path.join(destDir, "terms-of-use.txt");

copyFileSync(privacySrc, privacyDest);
copyFileSync(termsSrc, termsDest);

const privacyBuf = readFileSync(privacyDest);
const termsBuf = readFileSync(termsDest);
const privacyText = privacyBuf.toString("utf8");
const termsText = termsBuf.toString("utf8");

const privacyHash = sha256Utf8(privacyText);
const termsHash = sha256Utf8(termsText);
const privacyBytes = sha256Bytes(privacyBuf);
const termsBytes = sha256Bytes(termsBuf);

if (privacyHash !== EXPECTED_PRIVACY || privacyBytes !== EXPECTED_PRIVACY) {
  console.error("STOP privacy hash mismatch");
  console.error(`utf8=${privacyHash}`);
  console.error(`bytes=${privacyBytes}`);
  process.exit(1);
}
if (termsHash !== EXPECTED_TERMS || termsBytes !== EXPECTED_TERMS) {
  console.error("STOP terms hash mismatch");
  console.error(`utf8=${termsHash}`);
  console.error(`bytes=${termsBytes}`);
  process.exit(1);
}

const generated = `/**
 * Generated from src/legal/*.txt. Do not hand-edit the string bodies.
 * SHA-256 must remain ${EXPECTED_PRIVACY} / ${EXPECTED_TERMS}.
 */
export const CANONICAL_PRIVACY_POLICY_BODY = ${JSON.stringify(privacyText)};
export const CANONICAL_TERMS_OF_USE_BODY = ${JSON.stringify(termsText)};
export const CANONICAL_PRIVACY_POLICY_SHA256 =
  ${JSON.stringify(EXPECTED_PRIVACY)} as const;
export const CANONICAL_TERMS_OF_USE_SHA256 =
  ${JSON.stringify(EXPECTED_TERMS)} as const;
export const CANONICAL_PRIVACY_POLICY_VERSION = "privacy-2026-09-05" as const;
export const CANONICAL_TERMS_OF_USE_VERSION = "terms-2026-09-05" as const;
`;

writeFileSync(path.join(destDir, "canonical-bodies.generated.ts"), generated, "utf8");

const manifest = [
  "LEGAL_PRIVACY_VERSION=privacy-2026-09-05",
  "LEGAL_TERMS_VERSION=terms-2026-09-05",
  "LEGAL_DOCUMENTS_EFFECTIVE_AT=2026-09-05T00:00:00Z",
  "LEGAL_APPROVED_AT=2026-09-05T05:14:19Z",
  "LEGAL_APPROVED_BY=Rexford Demazeliere II, Founder",
  "LEGAL_APPROVAL_BASIS=founder_operator",
  `LEGAL_PRIVACY_CONTENT_HASH=${EXPECTED_PRIVACY}`,
  `LEGAL_TERMS_CONTENT_HASH=${EXPECTED_TERMS}`,
  "LEGAL_PRIVACY_DOCUMENT_ID=privacy",
  "LEGAL_TERMS_DOCUMENT_ID=terms",
  "AUTHENTICATED_WORKFLOW_READY=false",
  "",
].join("\n");
writeFileSync(
  path.join(ROOT, "legal_activation", "production-legal-manifest.approved.env"),
  manifest,
  "utf8",
);

console.log("canonical_privacy_hash_ok=true");
console.log("canonical_terms_hash_ok=true");
console.log(`privacy_bytes=${privacyBuf.length}`);
console.log(`terms_bytes=${termsBuf.length}`);
