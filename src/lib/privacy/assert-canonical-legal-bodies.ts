import "server-only";
import {
  CANONICAL_PRIVACY_POLICY_BODY,
  CANONICAL_PRIVACY_POLICY_SHA256,
  CANONICAL_TERMS_OF_USE_BODY,
  CANONICAL_TERMS_OF_USE_SHA256,
} from "@/legal/canonical-bodies.generated";
import { hashPolicyBody } from "./hash-policy-body";

/** Server-only: refuse to render if bundled UTF-8 bodies drifted from approved hashes. */
export function assertCanonicalLegalBodies(): void {
  if (hashPolicyBody(CANONICAL_PRIVACY_POLICY_BODY) !== CANONICAL_PRIVACY_POLICY_SHA256) {
    throw new Error("canonical privacy body hash mismatch");
  }
  if (hashPolicyBody(CANONICAL_TERMS_OF_USE_BODY) !== CANONICAL_TERMS_OF_USE_SHA256) {
    throw new Error("canonical terms body hash mismatch");
  }
}
