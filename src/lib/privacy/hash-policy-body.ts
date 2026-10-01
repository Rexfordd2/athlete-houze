import { createHash } from "node:crypto";

/** SHA-256 hex of a canonical policy body (UTF-8 bytes). */
export function hashPolicyBody(body: string): string {
  return createHash("sha256").update(body, "utf8").digest("hex");
}
