import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db/client";
import { requireApiAthleteWrite } from "@/lib/auth/api-guards";
import { getCurrentInternalUser } from "@/lib/auth/internal-user";
import { getOwnershipStore } from "@/lib/auth/ownership-store";
import {
  OAUTH_STATE_COOKIE,
  exchangeAuthorizationCode,
  isOAuthProvider,
  oauthReadiness,
  safeEqual,
} from "@/lib/integrations/external/oauth";
import {
  ExternalConnectError,
  consumeOAuthState,
  saveOAuthConnection,
} from "@/lib/integrations/external/store";
import { CONNECTED_APPS_PATH } from "@/lib/integrations/external/http";

export const dynamic = "force-dynamic";

function finish(request: NextRequest, provider: string, result: string): NextResponse {
  const target = new URL(CONNECTED_APPS_PATH, request.url);
  target.searchParams.set("external", provider);
  target.searchParams.set("result", result);
  const response = NextResponse.redirect(target, 303);
  response.cookies.set(OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/integrations/external",
    maxAge: 0,
  });
  return response;
}

/**
 * The provider sends the athlete back here. The state must match the cookie
 * set at authorize, belong to the signed-in user, be unused and unexpired.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider } = await context.params;
  if (!isOAuthProvider(provider)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const url = new URL(request.url);
  if (url.searchParams.get("error")) return finish(request, provider, "declined");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookie = request.cookies.get(OAUTH_STATE_COOKIE)?.value ?? "";
  if (!code || !state || code.length > 2048 || !safeEqual(cookie, `${provider}.${state}`)) {
    return finish(request, provider, "state_invalid");
  }

  const readiness = oauthReadiness(provider);
  if (!readiness.ready) return finish(request, provider, "not_configured");

  try {
    const user = await getCurrentInternalUser(getOwnershipStore());
    if (!user) return finish(request, provider, "signed_out");
    const athleteId = await consumeOAuthState(db, { provider, state, userId: user.id });
    if (!athleteId) return finish(request, provider, "state_invalid");
    await requireApiAthleteWrite(athleteId, "consent");

    const exchanged = await exchangeAuthorizationCode({
      provider,
      code,
      clientId: readiness.clientId,
      clientSecret: readiness.clientSecret,
      redirectUri: readiness.redirectUri,
    });
    if (!exchanged.ok) return finish(request, provider, "token_failed");

    const saved = await saveOAuthConnection(db, {
      athleteId,
      provider,
      tokens: exchanged.tokens,
      userId: user.id,
    });
    if (!saved.ok) {
      return finish(request, provider, saved.errorCode === "ACCOUNT_IN_USE" ? "account_in_use" : "provider_failed");
    }
    return finish(request, provider, "connected");
  } catch (error) {
    if (error instanceof ExternalConnectError) return finish(request, provider, error.code);
    return finish(request, provider, "failed");
  }
}
