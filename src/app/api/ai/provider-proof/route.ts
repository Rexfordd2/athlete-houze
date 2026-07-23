import { NextResponse } from "next/server";
import {
  getOptionalAuthenticatedIdentity,
  unauthorizedJsonResponse,
} from "@/lib/auth/identity";
import { buildProviderIntegrityProof } from "@/lib/ai/provider-integrity";

export const dynamic = "force-dynamic";

/**
 * Authenticated internal provider integrity proof.
 * Returns only non-secret architecture fields — never keys, tokens, or env dumps.
 */
export async function GET() {
  const identity = await getOptionalAuthenticatedIdentity();
  if (!identity.authenticated) {
    return unauthorizedJsonResponse();
  }

  const proof = await buildProviderIntegrityProof();
  return NextResponse.json({
    ok: true,
    proof: {
      configuredProvider: proof.configuredProvider,
      actualImplementation: proof.actualImplementation,
      invocationTransport: proof.invocationTransport,
      nativeBindingPresent: proof.nativeBindingPresent,
      externalApiKeyRequired: proof.externalApiKeyRequired,
      model: proof.model,
      primaryModel: proof.primaryModel,
      fastModel: proof.fastModel,
      strictMode: proof.strictMode,
      mockFallbackEnabled: proof.mockFallbackEnabled,
      rateLimits: proof.rateLimits,
    },
  });
}
